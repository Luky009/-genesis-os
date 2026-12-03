import { describe, expect, it } from 'vitest';
import { fetchAll, PAGE_SIZE } from '@/lib/genesis/export';
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ i }));
describe('owner export completeness', () => {
  it('pages past 1000 rows instead of truncating', async () => {
    const all = rows(PAGE_SIZE * 2 + 5);
    const r = await fetchAll(async (f, t) => ({ data: all.slice(f, t + 1), error: null }));
    expect(r.rows).toHaveLength(all.length); expect(r.status).toBe('complete');
  });
  it('fails on any mid-pagination error rather than returning partial data', async () => {
    await expect(fetchAll(async f => f === 0 ? { data: rows(PAGE_SIZE), error: null } : { data: null, error: { code: '42501' } })).rejects.toThrow();
  });
  it('fails on permission errors even for optional tables', async () => {
    await expect(fetchAll(async () => ({ data: null, error: { code: '42501' } }), true)).rejects.toThrow();
  });
  it('marks a not-yet-deployed optional table as unavailable, not complete', async () => {
    const r = await fetchAll(async () => ({ data: null, error: { code: 'PGRST205' } }), true);
    expect(r.status).toBe('unavailable_pending_migration');
  });
});