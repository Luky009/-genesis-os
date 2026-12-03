import { describe, expect, it } from 'vitest';
import { bothConsented, forcedConfidence, sanitizeInsights } from '@/lib/genesis/clone-learning';
import { redact } from '@/lib/genesis/intelligence';

const msgs = [{ id: 'm1', owner_id: 'A', created_at: '2026-11-20T10:00:00Z' }, { id: 'm2', owner_id: 'B', created_at: '2026-11-21T10:00:00Z' }];
const name = (id: string) => (id === 'A' ? 'Lukáš' : 'Bára');

describe('clone learning', () => {
  it('blocks when partner lacks clone_learning', () => { expect(bothConsented([{ accepted: true, ai: true, clone_learning: true }, { accepted: true, ai: true, clone_learning: false }])).toBe(false); });
  it('blocks when partner lacks ai', () => { expect(bothConsented([{ accepted: true, ai: true, clone_learning: true }, { accepted: true, ai: false, clone_learning: true }])).toBe(false); });
  it('blocks single member', () => { expect(bothConsented([{ accepted: true, ai: true, clone_learning: true }])).toBe(false); });
  it('allows only when both fully consent', () => { expect(bothConsented([{ accepted: true, ai: true, clone_learning: true }, { accepted: true, ai: true, clone_learning: true }])).toBe(true); });
  it('interpretation and emotion are forced low', () => { expect(forcedConfidence('interpretation', 'high')).toBe('low'); expect(forcedConfidence('emotion', 'high')).toBe('low'); expect(forcedConfidence('preference', 'high')).toBe('high'); });
  it('drops entry ids the server did not supply and derives provenance from messages', () => {
    const out = sanitizeInsights([{ type: 'fact', statement: 'X', confidence: 'high', entry_ids: ['m2', 'private-entry'], conflict_key: '' }, { type: 'fact', statement: 'Y', confidence: 'high', entry_ids: ['private-entry'], conflict_key: '' }], msgs, name);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ entry_ids: ['m2'], authors: ['Bára'], occurred_on: '2026-11-21', certainty: 'unverified' });
  });
  it('keeps both sides of a contradiction', () => {
    const out = sanitizeInsights([{ type: 'contradiction', statement: 'A říká ano', confidence: 'high', entry_ids: ['m1'], conflict_key: 'k' }, { type: 'contradiction', statement: 'B říká ne', confidence: 'high', entry_ids: ['m2'], conflict_key: 'k' }], msgs, name);
    expect(out.map(i => i.conflict_key)).toEqual(['k', 'k']);
    expect(out.every(i => i.confidence === 'low')).toBe(true);
  });
  it('rejects unknown types', () => { expect(sanitizeInsights([{ type: 'diagnosis', statement: 'Z', confidence: 'low', entry_ids: ['m1'], conflict_key: '' }], msgs, name)).toHaveLength(0); });
  it('redacts contacts', () => { expect(redact('pis na a@b.cz nebo +420 777 123 456').count).toBe(2); });
});