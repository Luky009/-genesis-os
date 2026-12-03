import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const sql = readFileSync('drizzle/pending/0012_shared_foundation_reports.sql', 'utf8');
const pins = [...sql.matchAll(/INSERT INTO public\.archive_identity_pins\(kind,sha256,note\) VALUES\('(\w+)','([a-f0-9]+)'/g)].map(m => [m[1], m[2]]);
// Static SQL-text checks only; these do not execute PostgreSQL or prove database behavior.
describe('archive identity pins (pending 0012, static SQL)', () => {
  it('pins exactly the owner-verified OCR hash and nothing else', () => {
    expect(pins).toEqual([['ocr', '2b9153e40026b1247e17e1834b986ed5fbe252419d8f8392b774d9fb909a3dd8']]);
  });
  it('has no PDF pin and the allowlist requires both PDF and OCR pins', () => {
    expect(pins.some(([k]) => k === 'pdf')).toBe(false);
    expect(sql).toContain("a.kind='pdf' AND a.page_count=51 AND a.sha256 IN (SELECT p.sha256 FROM public.archive_identity_pins p WHERE p.kind='pdf')");
    expect(sql).toContain("a.kind='ocr' AND a.sha256 IN (SELECT p.sha256 FROM public.archive_identity_pins p WHERE p.kind='ocr')");
  });
});