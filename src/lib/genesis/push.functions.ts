import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { PushPayload, PushSubscriptionRow } from './push.server';

const SUBJECT = 'https://genesis-os-mocha.vercel.app';

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}

/** VAPID pair from push_config, generated server-side on first use. */
async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const db = await admin();
  const { data, error } = await db.from('push_config').select('vapid_public,vapid_private').eq('id', 1).maybeSingle();
  if (error) throw new Error('Oznámení zatím nejsou připravená (chybí migrace 0014).');
  if (data) return { publicKey: data.vapid_public, privateKey: data.vapid_private };
  const { generateVapidKeys } = await import('./push.server');
  const keys = generateVapidKeys();
  const { error: insertError } = await db
    .from('push_config')
    .insert({ id: 1, vapid_public: keys.publicKey, vapid_private: keys.privateKey });
  if (insertError) {
    // Lost a race with a parallel first use: read the winner's keys.
    const { data: winner } = await db.from('push_config').select('vapid_public,vapid_private').eq('id', 1).maybeSingle();
    if (winner) return { publicKey: winner.vapid_public, privateKey: winner.vapid_private };
    throw new Error('Oznámení se nepodařilo připravit.');
  }
  return keys;
}

export type DeliverResult = { sent: number; total: number; failed: number };

async function deliver(userId: string, payload: PushPayload): Promise<DeliverResult> {
  const db = await admin();
  const { data: subs, error } = await db
    .from('push_subscriptions')
    .select('id,user_id,endpoint,p256dh,auth')
    .eq('user_id', userId);
  if (error) {
    console.error('[push] subscription lookup failed:', error.message);
    return { sent: 0, total: 0, failed: 0 };
  }
  if (!subs?.length) {
    console.warn('[push] recipient has no stored subscription; nothing sent');
    return { sent: 0, total: 0, failed: 0 };
  }
  const vapid = await vapidKeys();
  const { sendPush } = await import('./push.server');
  let sent = 0;
  let failed = 0;
  for (const sub of subs as PushSubscriptionRow[]) {
    const host = (() => { try { return new URL(sub.endpoint).host; } catch { return 'invalid-endpoint'; } })();
    try {
      const result = await sendPush(sub, payload, vapid, SUBJECT);
      if (result.ok) sent++;
      else {
        failed++;
        console.error(`[push] push service rejected delivery: host=${host} status=${result.status}`);
      }
      if (result.gone) await db.from('push_subscriptions').delete().eq('id', sub.id);
    } catch (e) {
      failed++;
      console.error(`[push] delivery error: host=${host}`, e instanceof Error ? e.message : e);
    }
  }
  return { sent, total: subs.length, failed };
}

const subscriptionInput = z.object({
  endpoint: z.string().url().max(2000).refine((u) => u.startsWith('https://'), 'endpoint musí být https'),
  p256dh: z.string().min(80).max(200),
  auth: z.string().min(16).max(100),
  userAgent: z.string().max(300).optional(),
});

/**
 * Store this device's subscription server-side. Doing it with the service
 * role (user_id taken from the verified session) avoids RLS upsert failures
 * when the same browser endpoint was previously stored for another account
 * on the same device, which silently left the recipient without a row.
 */
export const savePushSubscription = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((x: unknown) => subscriptionInput.parse(x))
  .handler(async ({ data, context }): Promise<{ saved: boolean }> => {
    const db = await admin();
    const { error } = await db.from('push_subscriptions').upsert(
      {
        user_id: context.userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        user_agent: data.userAgent ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' },
    );
    if (error) {
      console.error('[push] subscription save failed:', error.message);
      throw new Error('Odběr se nepodařilo uložit. Zkuste to prosím znovu.');
    }
    return { saved: true };
  });

/** Public VAPID key for PushManager.subscribe; safe to expose. */
export const getVapidPublicKey = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ publicKey: (await vapidKeys()).publicKey }));

/**
 * Notify the partner about a new shared chat message. Body never contains
 * message content. Respects the recipient's data consent; a missing
 * subscription or missing migration is a silent no-op so sending a message
 * never fails because of notifications.
 */
export const notifyPartnerMessage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ sent: number; reason?: string | undefined }> => {
    try {
      const db = await admin();
      const { data: members, error: membersError } = await db
        .from('members')
        .select('user_id,couple_id,display_name');
      if (membersError) {
        console.error('[push] members lookup failed:', membersError.message);
        return { sent: 0, reason: 'members-error' };
      }
      const me = members?.find((m) => m.user_id === context.userId);
      const partner = members?.find((m) => m.couple_id === me?.couple_id && m.user_id !== context.userId);
      if (!me || !partner) {
        console.warn('[push] no partner member found for sender; nothing sent');
        return { sent: 0, reason: 'no-partner' };
      }
      const { data: consent } = await db.from('consents').select('accepted').eq('user_id', partner.user_id).maybeSingle();
      if (!consent?.accepted) {
        console.warn('[push] recipient consent not accepted; nothing sent');
        return { sent: 0, reason: 'no-consent' };
      }
      const result = await deliver(partner.user_id, {
        title: 'Genesis OS',
        body: `Nová zpráva od ${me.display_name || 'partnera'}`,
        url: '/chat',
      });
      return { sent: result.sent, reason: result.total === 0 ? 'no-subscription' : result.failed > 0 && result.sent === 0 ? 'rejected' : undefined };
    } catch (e) {
      console.error('[push] notifyPartnerMessage failed:', e instanceof Error ? e.message : e);
      return { sent: 0, reason: 'error' };
    }
  });

/** Test notification to the caller's own devices. */
export const sendTestPush = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DeliverResult> => {
    return deliver(context.userId, {
      title: 'Genesis OS',
      body: 'Zkušební oznámení — push funguje.',
      url: '/chat',
    });
  });
