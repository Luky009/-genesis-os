import type { Entry } from './data';
import { object } from './data';

export const certaintyOptions = ['fakt', 'tvrzení', 'interpretace', 'neověřeno'] as const;
export type Certainty = typeof certaintyOptions[number];
export type ImportDraft = { body: string; source: string; date: string; certainty: Certainty; sensitivity: 'běžná' | 'citlivá'; proposed: boolean };

export function importedEntry(draft: ImportDraft, userId: string, consent: boolean) {
  if (!consent || !draft.body.trim() || !draft.source.trim()) throw new Error('Potvrďte vlastní souhlas, text a zdroj položky.');
  return {
    kind: 'memory', title: 'Ruční import', body: draft.body.trim(), owner_id: userId,
    shared: false, couple_id: null,
    payload: {
      imported: true, source: draft.source.trim(), source_date: draft.date || null,
      author_id: userId, certainty: draft.certainty, sensitivity: draft.sensitivity,
      consent: 'vlastník potvrdil', consent_at: new Date().toISOString(),
      sharing_proposal: draft.proposed, redaction_reviewed: true,
      perspective: 'Osobní pohled autora',
    },
  };
}

export function entrySource(entry: Entry) {
  const source = object(entry.payload)['source'];
  return typeof source === 'string' && source.trim() ? source : 'Vlastní záznam v aplikaci';
}

export function sharingState(entry: Entry) {
  return entry.shared ? 'Sdílená položka' : object(entry.payload)['sharing_proposal'] === true ? 'Návrh sdílení · stále soukromé' : 'Soukromá položka';
}

export function inventory(entries: Entry[], userId: string) {
  const own = entries.filter(entry => entry.owner_id === userId);
  const kinds = ['memory', 'import', 'checkin', 'message', 'duel'] as const;
  const categories = kinds.map(kind => ({ kind, count: own.filter(e => e.kind === kind).length }));
  const sources = new Map<string, number>();
  for (const entry of own.filter(e => e.kind !== 'import')) {
    const source = entrySource(entry);
    sources.set(source, (sources.get(source) ?? 0) + 1);
  }
  const imported = own.filter(e => e.kind === 'memory' && (object(e.payload)['imported'] === true || typeof object(e.payload)['source'] === 'string')).length;
  return { categories, sources: [...sources].map(([source, count]) => ({ source, count })), imported, total: own.length };
}