import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { redact } from './intelligence';
import { MESSAGES_PER_BATCH, candidateJsonSchema, foundationPrompt, nextCursor, sanitizeCandidates, type Candidate, type ChatCursor, type Ref } from './foundation';

const input = z.discriminatedUnion('source', [
  z.object({ source: z.literal('archive'), mode: z.enum(['private', 'joint']), from: z.number().int().min(1).max(51), to: z.number().int().min(1).max(51) }),
  z.object({ source: z.literal('chat'), mode: z.enum(['private', 'joint']), cursor: z.object({ at: z.string(), id: z.string().uuid() }).nullable() }),
]);
export type BatchResult = { kind: 'blocked'; reason: string } | { kind: 'ok'; candidates: Candidate[]; next: ChatCursor | 'done'; units: number; redactions: number };

/** One explicit batch. Gates are checked before any source text is read and again right before the model call. Saves nothing. */
export const foundationBatch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }): Promise<BatchResult> => {
    const { supabase, userId } = context;
    // Joint mode needs all gates of both members; private mode: archive = own gates, chat = both members' AI + learning.
    const gate = data.mode === 'joint' ? 'genesis_joint_ready' : data.source === 'archive' ? 'genesis_archive_ready' : 'genesis_learning_ready';
    const blocked = data.mode === 'joint' ? 'Společná analýza vyžaduje, aby oba členové udělili všechny souhlasy.' : data.source === 'archive' ? 'Archiv lze zpracovat jen s vaším souhlasem s archivem, AI a učením klonu.' : 'Společný chat vyžaduje souhlas s AI i učením klonu u obou členů.';
    const ready = async () => { const { data: ok, error } = await supabase.rpc(gate as never); return !error && ok === true; };
    if (!(await ready())) return { kind: 'blocked', reason: blocked };
    const allowed = new Map<string, Ref & { uncertain?: boolean }>(); let lines: string[] = []; let next: ChatCursor | 'done' = 'done'; let units = 0; let redactions = 0;
    const add = (label: string, body: string) => { const r = redact(body); redactions += r.count; lines.push(`${label} ${r.text}`); };
    if (data.source === 'archive') {
      // Server allowlist of the verified 51-page imported archive only; never other OCR/summary documents.
      const { data: allow, error: aErr } = await supabase.rpc('genesis_archive_sources' as never);
      const ids = (aErr ? [] : (allow as unknown as string[] | null) ?? []);
      if (!ids.length) return { kind: 'blocked', reason: 'Ověřený 51stránkový archiv nebyl nalezen. Nic se neanalyzuje.' };
      const { data: recs, error } = await supabase.from('memory_records').select('id,body,page_from,evidence_kind,certainty').eq('owner_id', userId).in('source_id', ids).in('evidence_kind', ['ocr', 'summary']).neq('review_status', 'withdrawn').order('page_from');
      if (error) throw new Error('Archiv se nepodařilo načíst.');
      for (const r of recs ?? []) {
        const inRange = r.page_from != null && r.page_from >= data.from && r.page_from <= data.to;
        if (!inRange) continue;
        const kind = r.evidence_kind === 'ocr' ? 'ocr_page' : 'summary_record';
        allowed.set(r.id, { kind, id: r.id, page: r.page_from, uncertain: r.certainty !== 'verified_original' });
        add(`[${r.id}] ${kind === 'ocr_page' ? `OCR strana ${r.page_from} (neověřený přepis, primární index)` : `Souhrn (sekundární) str. ${r.page_from}`}:`, r.body);
        if (kind === 'ocr_page') units++;
      }
    } else {
      const { data: me } = await supabase.from('members').select('couple_id').eq('user_id', userId).maybeSingle();
      if (!me) return { kind: 'blocked', reason: blocked };
      let q = supabase.from('entries').select('id,owner_id,body,created_at').eq('kind', 'message').eq('shared', true).eq('couple_id', me.couple_id).order('created_at').order('id').limit(MESSAGES_PER_BATCH);
      if (data.cursor) q = q.or(`created_at.gt.${data.cursor.at},and(created_at.eq.${data.cursor.at},id.gt.${data.cursor.id})`);
      const { data: rows, error } = await q;
      if (error) throw new Error('Zprávy se nepodařilo načíst.');
      for (const m of rows ?? []) { allowed.set(m.id, { kind: 'message', id: m.id }); add(`[${m.id}] ${m.owner_id === userId ? 'Vlastník' : 'Druhý člen'} (${m.created_at.slice(0, 16)}):`, m.body); }
      units = rows?.length ?? 0; next = nextCursor(rows ?? []);
    }
    if (!lines.length) return { kind: 'ok', candidates: [], next, units, redactions };
    if (!(await ready())) return { kind: 'blocked', reason: blocked };
    const { runStructured, GatewayError } = await import('./ai/gateway.server');
    try {
      const out = await runStructured<{ candidates: Parameters<typeof sanitizeCandidates>[0] }>(foundationPrompt, lines.join('\n'), undefined, candidateJsonSchema);
      lines = [];
      return { kind: 'ok', candidates: sanitizeCandidates(out.candidates ?? [], allowed), next, units, redactions };
    } catch (e) { throw new Error(e instanceof GatewayError ? e.message : 'AI dávku se nepodařilo dokončit.'); }
  });