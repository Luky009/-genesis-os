import { createServerFn } from '@tanstack/react-start';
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

async function deliver(userId: string, payload: PushPayload): Promise<number> {
  const db = await admin();
  const { data: subs, error } = await db
    .from('push_subscriptions')
    .select('id,user_id,endpoint,p256dh,auth')
    .eq('user_id', userId);
  if (error || !subs?.length) return 0;
  const vapid = await vapidKeys();
  const { sendPush } = await import('./push.server');
  let sent = 0;
  for (const sub of subs as PushSubscriptionRow[]) {
    try {
      const result = await sendPush(sub, payload, vapid, SUBJECT);
      if (result.ok) sent++;
      if (result.gone) await db.from('push_subscriptions').delete().eq('id', sub.id);
    } catch {
      // One dead endpoint must not block the others.
    }
  }
  return sent;
}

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
  .handler(async ({ context }): Promise<{ sent: number }> => {
    try {
      const db = await admin();
      const { data: members } = await db.from('members').select('user_id,couple_id,display_name');
      const me = members?.find((m) => m.user_id === context.userId);
      const partner = members?.find((m) => m.couple_id === me?.couple_id && m.user_id !== context.userId);
      if (!me || !partner) return { sent: 0 };
      const { data: consent } = await db.from('consents').select('accepted').eq('user_id', partner.user_id).maybeSingle();
      if (!consent?.accepted) return { sent: 0 };
      const sent = await deliver(partner.user_id, {
        title: 'Genesis OS',
        body: `Nová zpráva od ${me.display_name || 'partnera'}`,
        url: '/chat',
      });
      return { sent };
    } catch {
      return { sent: 0 };
    }
  });

/** Test notification to the caller's own devices. */
export const sendTestPush = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ sent: number }> => {
    const sent = await deliver(context.userId, {
      title: 'Genesis OS',
      body: 'Zkušební oznámení — push funguje.',
      url: '/chat',
    });
    return { sent };
  });
