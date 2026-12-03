import { describe, it, expect } from 'vitest';
import { filterRecords, pageRef, pendingImport, pendingRecordRows, type MemoryRecord } from '@/lib/genesis/memory';
const rec = (p: Partial<MemoryRecord>): MemoryRecord => ({ id: 'x', source_id: 's', owner_id: 'u', body: 'b', occurred_on: null, page_from: null, page_to: null, claim_type: 'paraphrase', certainty: 'unverified', sensitivity: 'sensitive', review_status: 'draft', people: [], topics: [], confidence: null, source_entry_ids: [], media_unavailable: false, visibility: 'private', created_at: '', updated_at: '', evidence_kind: 'summary', source_author: '', conflict_key: '', ...p });
describe('memory engine', () => {
  it('pending import stays private, unverified and contains no direct quotes', () => {
    const rows = pendingRecordRows('owner', 'src');
    expect(rows.every(r => r.visibility === 'private' && r.certainty === 'unverified')).toBe(true);
    expect(rows.some(r => r.claim_type === 'direct_quote')).toBe(false);
    expect(pendingImport.chat.page_count).toBe(51);
    expect(pendingImport.chat.artifact_status).toBe('pending_upload');
  });
  it('filters by person, topic and date range and sorts chronologically', () => {
    const list = [rec({ id: 'b', occurred_on: '2026-08-30', people: ['Bára'], topics: ['eskalace'] }), rec({ id: 'a', occurred_on: '2026-08-19', people: ['Lukáš'] })];
    expect(filterRecords(list, { person: '', topic: '', from: '', to: '' }).map(r => r.id)).toEqual(['a', 'b']);
    expect(filterRecords(list, { person: 'Bára', topic: '', from: '', to: '' }).map(r => r.id)).toEqual(['b']);
    expect(filterRecords(list, { person: '', topic: 'eskalace', from: '', to: '' }).map(r => r.id)).toEqual(['b']);
    expect(filterRecords(list, { person: '', topic: '', from: '2026-08-20', to: '2026-08-31' }).map(r => r.id)).toEqual(['b']);
  });
  it('formats page references', () => {
    expect(pageRef({ page_from: 4, page_to: 6 })).toBe('str. 4–6');
    expect(pageRef({ page_from: null, page_to: null })).toBe('Bez čísla strany');
  });
});