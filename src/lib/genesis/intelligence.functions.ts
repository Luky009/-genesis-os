import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { AI_DISCLAIMER, crisisContacts, detectCrisis, formatRecordsForPrompt, pagesOf, redact, sanitizeOutput, systemPrompts, type IntelligenceResult } from './intelligence';

const input = z.object({
  module: z.enum(['mirror', 'emotional', 'clone']),
  recordIds: z.array(z.string().uuid()).max(30).default([]),
  text: z.string().max(6000).default(''),
  cloneId: z.string().uuid().nullable().default(null),
  threadId: z.string().uuid().nullable().default(null),
});

/** User-initiated only. Checks consents.accepted AND consents.ai, reads only the caller's own records under RLS, saves nothing. */
export const runIntelligence = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }): Promise<IntelligenceResult> => {
    const { supabase, userId } = context;
    const { data: consent } = await supabase.from('consents').select('accepted,ai').eq('user_id', userId).maybeSingle();
    if (!consent?.accepted || !consent.ai) throw new Error('Pro AI funkce je nutný základní souhlas i souhlas s AI (Nastavení).');
    if ((data.module === 'emotional' || data.module === 'clone') && detectCrisis(data.text)) return { kind: 'safety', module: data.module, contacts: crisisContacts };
    if (data.module === 'emotional' && !data.text.trim()) throw new Error('Vložte text, který chcete reflektovat.');
    if (data.module === 'mirror' && data.recordIds.length === 0) throw new Error('Vyberte alespoň jeden záznam.');
    if (data.module === 'clone') {
      if (!data.cloneId || !data.text.trim()) throw new Error('Vyberte klon a napište otázku.');
      const { data: clone } = await supabase.from('ai_clones').select('id,enabled').eq('id', data.cloneId).eq('owner_id', userId).maybeSingle();
      if (!clone?.enabled) throw new Error('Klon neexistuje nebo je vypnutý.');
      if (data.threadId) {
        const { data: thread, error: threadError } = await supabase.from('entries').select('id,payload').eq('id', data.threadId).eq('owner_id', userId).eq('kind', 'clone_thread').maybeSingle();
        if (threadError || !thread || (thread.payload as Record<string, unknown> | null)?.['clone_id'] !== data.cloneId) throw new Error('Konverzační vlákno není dostupné pro tento klon.');
      }
    }
    let conversationHistory = '';
    if (data.module === 'clone' && data.threadId) {
      const { data: prior, error: historyError } = await supabase.from('entries').select('body,payload,created_at').eq('owner_id', userId).eq('kind', 'message').contains('payload', { mode: 'clone', thread_id: data.threadId }).order('created_at', { ascending: false }).limit(30);
      if (historyError) throw new Error('Historii konverzace se nepodařilo načíst.');
      conversationHistory = (prior ?? []).slice().reverse().slice(0, -1).map(m => {
        const p = m.payload as Record<string, unknown> | null;
        return `${p?.['speaker'] === 'assistant' ? 'AI klon' : 'Uživatel'}: ${String(m.body).slice(0, 6000)}`;
      }).join('\n');
    }
    let q = supabase.from('memory_records').select('id,body,claim_type,occurred_on,page_from,page_to,sensitivity,review_status,source_id,source_author,evidence_kind,certainty,memory_sources!inner(context_role,perspective,origin_note,supplied_by)').eq('owner_id', userId).neq('review_status', 'withdrawn');
    // A relationship archive is working evidence, never a personal profile for a self-clone.
    if (data.module === 'clone') q = q.eq('memory_sources.context_role', 'personal');
    q = data.module === 'clone' && data.recordIds.length === 0 ? q.order('occurred_on', { ascending: false }).limit(30) : q.in('id', data.recordIds.length ? data.recordIds : ['00000000-0000-0000-0000-000000000000']);
    const { data: records, error } = await q;
    if (error) throw new Error('Záznamy se nepodařilo načíst.');
    const recs = records ?? [];
    if (data.recordIds.length && recs.length !== new Set(data.recordIds).size) throw new Error('Některé záznamy nejsou dostupné nebo nejsou osobním kontextem klonu.');
    const ids = recs.map(r => r.id);
    const fr = formatRecordsForPrompt(recs.map(r => ({ ...r, context_role: r.memory_sources.context_role })));
    const { data: corrections, error: correctionError } = await supabase.from('memory_corrections').select('record_id,body,revision,kind').in('record_id', ids).order('created_at');
    if (correctionError) throw new Error('Doplnění zdrojů se nepodařilo načíst.');
    const additions = redact((corrections ?? []).map(c => `[${c.record_id}] Doplnění verze ${c.revision} (${c.kind}, pouze vlastní doplnění, nikoli potvrzení partnera): ${c.body}`).join('\n'));
    const userRed = redact(data.text);
    // Partner's own perspective is never read here (owner-only RLS); so it is not available.
    const otherAvailable = false;
    const prompt = `Záznamy (soukromé, vlastník = přihlášený uživatel; vztahový pracovní kontext NENÍ potvrzením druhého partnera):\n${fr.text || '(žádné)'}\n\nVerzovaná doplnění, původní záznam nepřepisují:\n${additions.text || '(žádná)'}\n\n${data.module === 'clone' ? `Předchozí zprávy tohoto soukromého vlákna (chronologicky; pouze kontext, nikoli důkazy):\n${conversationHistory || '(začátek konverzace)'}\n\n` : ''}Perspektiva druhé osoby osobně potvrzená jejím účtem: NEDOSTUPNÁ.\n\n${data.module === 'mirror' ? '' : `Text uživatele:\n${userRed.text}`}`;
    const { runStructured, INTELLIGENCE_MODEL, GatewayError } = await import('./ai/gateway.server');
    try {
      const out = await runStructured(systemPrompts[data.module], prompt);
      return { kind: 'analysis', module: data.module, output: sanitizeOutput(out, ids, otherAvailable), evidence: recs.map(r => ({ record_id: r.id, pages: pagesOf(r), claim_type: r.claim_type })), record_ids: ids, model: INTELLIGENCE_MODEL, other_perspective_available: otherAvailable, redactions: fr.redactions + userRed.count + additions.count, disclaimer: AI_DISCLAIMER };
    } catch (e) { throw new Error(e instanceof GatewayError ? e.message : 'AI analýzu se nepodařilo dokončit.'); }
  });