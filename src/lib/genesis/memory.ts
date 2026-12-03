import type { Tables, TablesInsert } from '@/integrations/supabase/types';
export type MemorySource = Tables<'memory_sources'>;
export type MemoryRecord = Tables<'memory_records'>;
export type MemoryCorrection = Tables<'memory_corrections'>;
export type ClaimType = MemoryRecord['claim_type'];
export const claimLabels: Record<string, string> = { direct_quote: 'Přímá citace', paraphrase: 'Parafráze', interpretation: 'Interpretace', hypothesis: 'Hypotéza' };
export const certaintyLabels: Record<string, string> = { verified_original: 'Ověřeno v originálu', ocr_unverified: 'OCR, neověřeno', unverified: 'Neověřeno', uncertain: 'Nejisté' };
export const sensitivityLabels: Record<string, string> = { ordinary: 'Běžná', sensitive: 'Citlivá', safety: 'Bezpečnostní' };
export const reviewLabels: Record<string, string> = { draft: 'Koncept', reviewed: 'Zkontrolováno', disputed: 'Zpochybněno', withdrawn: 'Staženo' };
export const artifactLabels: Record<string, string> = { pending_upload: 'Originál čeká na připojení', attached: 'Originál připojen', not_applicable: 'Bez souboru' };

export type MemoryFilter = { person: string; topic: string; from: string; to: string };
export function filterRecords(records: MemoryRecord[], f: MemoryFilter) {
  return records
    .filter(r => (!f.person || r.people.includes(f.person)) && (!f.topic || r.topics.includes(f.topic)) && (!f.from || (r.occurred_on ?? '') >= f.from) && (!f.to || (!!r.occurred_on && r.occurred_on <= f.to)))
    .sort((a, b) => (a.occurred_on ?? '9999').localeCompare(b.occurred_on ?? '9999'));
}
export function pageRef(r: Pick<MemoryRecord, 'page_from' | 'page_to'>) {
  if (!r.page_from) return 'Bez čísla strany';
  return r.page_to && r.page_to !== r.page_from ? `str. ${r.page_from}–${r.page_to}` : `str. ${r.page_from}`;
}

/** Pending private import proposal. Paraphrases of the working summary only — no verified quotes until the original PDF is attached. */
export const pendingImport = {
  chat: { title: 'Poslední chat.pdf (WhatsApp „Bara 2“)', source_kind: 'chat_pdf', origin_note: 'Originál 51 obrazových stran, předložený jednostranně Lukášem. Soubor zatím nebyl připojen; OCR je pouze pomocné. Vynechaná média jsou nedostupná.', period_start: '2026-08-19', period_end: '2026-09-01', page_count: 51, artifact_status: 'pending_upload', perspective: 'one_sided' },
  summary: { title: 'Pracovní výtah (1. 9. 2026)', source_kind: 'working_summary', origin_note: 'Pracovní souhrn, nikoli úplný export ani klinická dokumentace. Jednostranný zdroj; čeká na ověření proti originálu.', period_start: '2026-08-19', period_end: '2026-09-01', page_count: null, artifact_status: 'pending_upload', perspective: 'one_sided' },
  records: [
    { occurred_on: '2026-08-19', claim_type: 'paraphrase', body: 'Začátek dostupného konfliktu: témata důvěry a rozdílného pohledu na událost.', topics: ['důvěra'] },
    { occurred_on: '2026-08-24', claim_type: 'paraphrase', body: 'Vztahové vyčerpání a otázka odchodu se prolínají s praktickými tématy (doprava, jídlo, děti, peníze, domácnost).', topics: ['domácnost', 'budoucnost'] },
    { occurred_on: '2026-08-30', claim_type: 'paraphrase', body: 'Hlavní eskalační blok: střídání proseb, omluv, výčitek, odchodu a pokusů o obnovení kontaktu na obou stranách.', topics: ['eskalace'] },
    { occurred_on: '2026-08-31', claim_type: 'paraphrase', body: 'Pokračující zranění, otázky budoucnosti vztahu a současně žádosti o prostor.', topics: ['budoucnost'] },
    { occurred_on: '2026-09-01', claim_type: 'paraphrase', body: 'Poslední známý screenshot; další pokračování v podkladu není.', topics: ['budoucnost'] },
    { occurred_on: null, claim_type: 'hypothesis', body: 'Pracovní model cyklu: vnímané odmítnutí → tlak → tvrdší reakce → potvrzení obavy → eskalace. Neověřený interpretační model z omezeného materiálu, ne popis každé interakce.', topics: ['eskalace'] },
  ],
} as const;

export function pendingRecordRows(ownerId: string, sourceId: string): TablesInsert<'memory_records'>[] {
  return pendingImport.records.map(r => ({ owner_id: ownerId, source_id: sourceId, body: r.body, occurred_on: r.occurred_on, claim_type: r.claim_type, certainty: 'unverified', sensitivity: 'sensitive', review_status: 'draft', people: ['Bára', 'Lukáš'], topics: [...r.topics], visibility: 'private' }));
}