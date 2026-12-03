// Owner export helpers: page every table so nothing is silently truncated, and report completeness honestly.
export type PageResult = { data: unknown[] | null; error: { code?: string; message?: string } | null };
export type FetchPage = (from: number, to: number) => PromiseLike<PageResult>;
export type TableStatus = 'complete' | 'unavailable_pending_migration';
export const PAGE_SIZE = 1000;
export const MAX_ROWS = 100_000;
const MISSING = new Set(['42P01', 'PGRST205', 'PGRST204']);

export async function fetchAll(fetchPage: FetchPage, optional = false): Promise<{ rows: unknown[]; status: TableStatus }> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) {
      if (optional && from === 0 && error.code && MISSING.has(error.code)) return { rows: [], status: 'unavailable_pending_migration' };
      throw new Error('Export se nezdařil; nic nebylo staženo, aby se neúplná data nevydávala za úplná.');
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return { rows, status: 'complete' };
    if (rows.length >= MAX_ROWS) throw new Error('Export přesahuje bezpečný limit; nic nebylo staženo.');
  }
}