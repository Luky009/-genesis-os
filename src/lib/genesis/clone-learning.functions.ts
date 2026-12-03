import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { crisisContacts, detectCrisis, redact } from './intelligence';
import { LEARNING_DISCLAIMER, MAX_LEARNING_MESSAGES, insightJsonSchema, learningPrompt, sanitizeInsights, type Insight, type RawInsight } from './clone-learning';

export type LearningResult = { kind: 'blocked'; reason: string } | { kind: 'safety'; contacts: typeof crisisContacts } | { kind: 'insights'; insights: Insight[]; messages: number; redactions: number; disclaimer: string };
const BLOCKED = 'Učení vyžaduje souhlas s AI i s učením klonu u obou členů. Nic nebylo načteno ani odesláno.';

/** Explicit click only. Both members' consents are checked BEFORE reading messages and again right before the model call. Saves nothing. */
export const learnFromSharedChat = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LearningResult> => {
    const { supabase, userId } = context;
    const ready = async () => { const { data, error } = await supabase.rpc('genesis_learning_ready' as never); return !error && data === true; };
    if (!(await ready())) return { kind: 'blocked', reason: BLOCKED };
    const { data: me } = await supabase.from('members').select('couple_id').eq('user_id', userId).maybeSingle();
    if (!me) return { kind: 'blocked', reason: BLOCKED };
    const [{ data: msgs, error }, { data: members }] = await Promise.all([
      supabase.from('entries').select('id,owner_id,body,created_at').eq('kind', 'message').eq('shared', true).eq('couple_id', me.couple_id).order('created_at', { ascending: false }).limit(MAX_LEARNING_MESSAGES),
      supabase.from('members').select('user_id,display_name').eq('couple_id', me.couple_id),
    ]);
    if (error) throw new Error('Zprávy se nepodařilo načíst.');
    const list = (msgs ?? []).reverse();
    if (!list.length) return { kind: 'blocked', reason: 'Ve společném chatu zatím nejsou sdílené zprávy.' };
    if (list.some(m => detectCrisis(m.body))) return { kind: 'safety', contacts: crisisContacts };
    const name = (id: string) => (members ?? []).find(m => m.user_id === id)?.display_name || 'člen';
    let redactions = 0;
    const text = list.map(m => { const r = redact(m.body); redactions += r.count; return `[${m.id}] ${m.owner_id === userId ? 'Vlastník' : 'Druhý člen'} (${m.created_at.slice(0, 10)}): ${r.text}`; }).join('\n');
    if (!(await ready())) return { kind: 'blocked', reason: BLOCKED };
    const { runStructured, GatewayError } = await import('./ai/gateway.server');
    try {
      const out = await runStructured<{ insights: RawInsight[] }>(learningPrompt, `Sdílené zprávy:\n${text}`, undefined, insightJsonSchema);
      return { kind: 'insights', insights: sanitizeInsights(out.insights ?? [], list, name), messages: list.length, redactions, disclaimer: LEARNING_DISCLAIMER };
    } catch (e) { throw new Error(e instanceof GatewayError ? e.message : 'AI analýzu se nepodařilo dokončit.'); }
  });