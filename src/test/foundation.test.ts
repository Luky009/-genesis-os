import { describe, expect, it } from 'vitest';
import { archiveReady, chatReady, dedupe, estimateCalls, jointReady, nextCursor, nextGate, pageBatches, sanitizeCandidates, type Candidate, type MemberGates } from '@/lib/genesis/foundation';
import { redact } from '@/lib/genesis/intelligence';

const m = (o: Partial<MemberGates>): MemberGates => ({ me: false, name: '', ai: true, clone_learning: true, historical_archive: 'granted', shared_analysis: 'granted', ...o });
const c = (o: Partial<Candidate>): Candidate => ({ type: 'fact', statement: 'X', confidence: 'low', refs: [{ kind: 'ocr_page', id: 'p1', page: 1 }], conflict_key: '', perspective: 'both', safety: false, ocr_uncertain: true, ...o });

describe('historical foundation', () => {
  it('covers all 51 pages with no gaps', () => { const b = pageBatches(); expect(b).toHaveLength(11); const pages = b.flatMap(([f, t]) => Array.from({ length: t - f + 1 }, (_, i) => f + i)); expect(pages).toEqual(Array.from({ length: 51 }, (_, i) => i + 1)); });
  it('pages chat beyond 50 with a keyset cursor', () => {
    const rows = Array.from({ length: 150 }, (_, i) => ({ id: `id${i}`, created_at: `2026-11-01T00:00:${String(i % 60).padStart(2, '0')}Z` }));
    expect(nextCursor(rows)).toEqual({ at: rows[149]!.created_at, id: 'id149' }); expect(nextCursor(rows.slice(0, 20))).toBe('done');
  });
  it('estimates calls', () => { expect(estimateCalls(51, 301)).toBe(11 + 3); });
  it('one member declining blocks joint output', () => { expect(jointReady([m({}), m({ historical_archive: 'declined' })])).toBe(false); expect(jointReady([m({}), m({})])).toBe(true); });
  it('archive needs own grant only, chat needs both', () => { expect(archiveReady(m({ shared_analysis: 'pending' }))).toBe(true); expect(archiveReady(m({ historical_archive: 'revoked' }))).toBe(false); expect(chatReady([m({}), m({ clone_learning: false })])).toBe(false); });
  it('gate transitions', () => { expect(nextGate('pending', 'revoke')).toBeNull(); expect(nextGate('granted', 'revoke')).toBe('revoked'); expect(nextGate('granted', 'decline')).toBeNull(); expect(nextGate('declined', 'grant')).toBe('granted'); });
  it('dedupes identical statements on the same primary refs, attaching secondary refs without duplicating', () => {
    const out = dedupe([c({}), c({ statement: 'x.', refs: [{ kind: 'ocr_page', id: 'p1', page: 1 }, { kind: 'summary_record', id: 's1', page: 1 }] })]);
    expect(out).toHaveLength(1); expect(out[0]!.refs.map(r => r.id)).toEqual(['p1', 's1']);
  });
  it('keeps different statements and both sides of contradictions', () => {
    expect(dedupe([c({}), c({ statement: 'Y' })])).toHaveLength(2);
    expect(dedupe([c({ type: 'contradiction', statement: 'ano', conflict_key: 'k' }), c({ type: 'contradiction', statement: 'ne', conflict_key: 'k' })])).toHaveLength(2);
  });
  it('drops refs not supplied by the server and forces OCR-uncertain to low', () => {
    const allowed = new Map([['p1', { kind: 'ocr_page' as const, id: 'p1', page: 1, uncertain: true }]]);
    const out = sanitizeCandidates([{ type: 'fact', statement: 'A', confidence: 'high', ref_ids: ['p1', 'private'], conflict_key: '', perspective: 'owner', safety: false }, { type: 'fact', statement: 'B', confidence: 'high', ref_ids: ['private'], conflict_key: '', perspective: 'owner', safety: false }], allowed);
    expect(out).toHaveLength(1); expect(out[0]).toMatchObject({ confidence: 'low', ocr_uncertain: true, refs: [{ id: 'p1' }] });
  });
  it('keeps safety signal flag and rejects diagnosis type', () => {
    const allowed = new Map([['p1', { kind: 'ocr_page' as const, id: 'p1', page: 1 }]]);
    expect(sanitizeCandidates([{ type: 'emotion', statement: 'S', confidence: 'high', ref_ids: ['p1'], conflict_key: '', perspective: 'other', safety: true }], allowed)[0]).toMatchObject({ safety: true, confidence: 'low' });
    expect(sanitizeCandidates([{ type: 'diagnosis', statement: 'S', confidence: 'high', ref_ids: ['p1'], conflict_key: '', perspective: 'other', safety: false }], allowed)).toHaveLength(0);
  });
  it('redacts PII', () => { expect(redact('x@y.cz 777 123 456').count).toBe(2); });
});