import { describe, expect, it } from 'vitest';
import { importedEntry, inventory, sharingState, type ImportDraft } from '@/lib/genesis/inventory';
import type { Entry } from '@/lib/genesis/data';

const draft: ImportDraft = { body: 'Vlastní poznámka', source: 'Zápisník', date: '2026-11-23', certainty: 'neověřeno', sensitivity: 'citlivá', proposed: true };
const row = (owner: string, kind: string, payload: Entry['payload'] = {}): Entry => ({ id: `${owner}-${kind}`, owner_id: owner, kind, payload, title: '', body: '', shared: false, couple_id: null, created_at: '2026-11-23' });

describe('Soukromý ruční import a inventář', () => {
  it('návrh sdílení nikdy automaticky nesdílí import', () => {
    const entry = importedEntry(draft, 'A', true);
    expect(entry.shared).toBe(false);
    expect(entry.couple_id).toBeNull();
    expect(entry.payload.sharing_proposal).toBe(true);
    expect(sharingState({ ...row('A', 'memory'), ...entry })).toBe('Návrh sdílení · stále soukromé');
  });
  it('bez souhlasu vlastníka nelze připravit uložitelný import', () => {
    expect(() => importedEntry(draft, 'A', false)).toThrow();
  });
  it('metadata zaznamenávají vlastníka, původ, datum a jistotu bez domýšlení', () => {
    expect(importedEntry(draft, 'A', true).payload).toMatchObject({ author_id: 'A', source: 'Zápisník', source_date: '2026-11-23', certainty: 'neověřeno', sensitivity: 'citlivá', consent: 'vlastník potvrdil' });
  });
  it('inventář počítá pouze skutečné vlastní položky, nikoli partnerovy', () => {
    const result = inventory([row('A', 'memory', { imported: true, source: 'Zápisník' }), row('B', 'memory'), row('A', 'checkin')], 'A');
    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.categories.find(c => c.kind === 'message')?.count).toBe(0);
    expect(result.sources).toContainEqual({ source: 'Zápisník', count: 1 });
  });
  it('prázdný inventář neobsahuje vymyšlené importy', () => {
    expect(inventory([], 'A').imported).toBe(0);
    expect(inventory([], 'A').sources).toEqual([]);
  });
});