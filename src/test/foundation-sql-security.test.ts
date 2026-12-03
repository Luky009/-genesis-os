import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sql = readFileSync('drizzle/pending/0012_shared_foundation_reports.sql', 'utf8');
const section = (start: string, end: string) => {
  const from = sql.indexOf(start);
  const to = sql.indexOf(end, from + start.length);
  expect(from, `missing ${start}`).toBeGreaterThanOrEqual(0);
  expect(to, `missing ${end}`).toBeGreaterThan(from);
  return sql.slice(from, to);
};
const rawGuard = section('CREATE OR REPLACE FUNCTION public.genesis_contains_raw_source(txt text)', 'REVOKE EXECUTE ON FUNCTION public.genesis_contains_raw_source(text)');
const publish = section('CREATE OR REPLACE FUNCTION public.genesis_publish_foundation_report(summary text, insights jsonb)', 'REVOKE EXECUTE ON FUNCTION public.genesis_archive_sources()');
const save = section('CREATE OR REPLACE FUNCTION public.genesis_save_foundation_insights(source_uuid uuid, insights jsonb)', 'CREATE TABLE public.shared_foundation_reports(');

// STATIC SQL-text checks only: no PostgreSQL execution, schema creation or behavior claim.
describe('pending 0012 static SQL security invariants', () => {
  it('derives archive ownership and shared-message authorship from trusted database rows', () => {
    expect(sql).toContain('s.owner_id=auth.uid()');
    expect(sql).toContain("WHERE id=(ref->>'id')::uuid AND owner_id=who AND source_id=ANY(allow)");
    expect(sql).toContain("WHERE id=(ref->>'id')::uuid AND kind='message' AND shared AND couple_id=pair");
    expect(sql).toContain("'author_id',ee.owner_id");
    expect(sql).toContain("'supplied_by',who");
  });

  it('checks private insight statements and published summaries for raw source text', () => {
    expect(publish).toContain('IF public.genesis_contains_raw_source(summary)');
    expect(save).toContain("IF public.genesis_contains_raw_source(i->>'statement')");
  });

  it('checks joint consent before publishing reads source text or references', () => {
    const gate = publish.indexOf('NOT public.genesis_joint_ready()');
    const raw = publish.indexOf('public.genesis_contains_raw_source(summary)');
    const refs = publish.indexOf('public.genesis_foundation_refs');
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(raw).toBeGreaterThan(gate);
    expect(refs).toBeGreaterThan(raw);
  });

  it('uses an empty search_path on every SECURITY DEFINER function', () => {
    const headers = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(genesis_\w+)\(([^)]*)\)([\s\S]*?) AS \$f\$/g)];
    expect(headers.map(match => match[1]).sort()).toEqual([
      'genesis_archive_sources',
      'genesis_contains_raw_source',
      'genesis_foundation_member_left',
      'genesis_foundation_refs',
      'genesis_publish_foundation_report',
      'genesis_save_foundation_insights',
    ]);
    for (const match of headers) expect(match[3], match[1]).toContain("SECURITY DEFINER SET search_path TO ''");
  });

  it('keeps internal source-reading helpers away from authenticated callers', () => {
    expect(sql).toContain('REVOKE EXECUTE ON FUNCTION public.genesis_contains_raw_source(text) FROM public, anon, authenticated;');
    expect(sql).toContain('REVOKE EXECUTE ON FUNCTION public.genesis_archive_sources(), public.genesis_foundation_refs(jsonb), public.genesis_publish_foundation_report(text,jsonb) FROM public, anon;');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.genesis_foundation_refs(jsonb) TO service_role;');
    expect(sql).not.toContain('GRANT EXECUTE ON FUNCTION public.genesis_foundation_refs(jsonb) TO authenticated');
  });

  it('forces RLS and requires pair membership, joint consent and own authorship', () => {
    expect(sql).toContain('ALTER TABLE public.archive_identity_pins ENABLE ROW LEVEL SECURITY;');
    expect(sql).not.toContain('GRANT SELECT ON public.archive_identity_pins TO authenticated');
    expect(sql).toContain('ALTER TABLE public.shared_foundation_reports ENABLE ROW LEVEL SECURITY; ALTER TABLE public.shared_foundation_reports FORCE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.shared_foundation_comments ENABLE ROW LEVEL SECURITY; ALTER TABLE public.shared_foundation_comments FORCE ROW LEVEL SECURITY;');
    expect(sql).toContain('GRANT SELECT, DELETE ON public.shared_foundation_reports TO authenticated;');
    expect(sql).not.toContain('GRANT INSERT ON public.shared_foundation_reports TO authenticated');
    expect(sql).toContain('AND (select public.genesis_joint_ready())');
    expect(sql).toContain('author_id=(select auth.uid())');
  });

  it('strips private record/source IDs from shared refs and never copies raw row bodies', () => {
    expect(publish).toContain("r - 'record_id' - 'source_id'");
    expect(publish).not.toContain('rr.body');
    expect(publish).not.toContain('ee.body');
  });

  it('keeps deletion cleanup and its trigger-only EXECUTE boundary', () => {
    expect(sql).toContain('DELETE FROM public.shared_foundation_comments WHERE author_id=OLD.user_id;');
    expect(sql).toContain('DELETE FROM public.shared_foundation_reports WHERE created_by=OLD.user_id AND couple_id=OLD.couple_id;');
    expect(sql).toContain('REVOKE EXECUTE ON FUNCTION public.genesis_foundation_member_left() FROM public, anon, authenticated;');
    expect(sql).toContain('CREATE TRIGGER members_foundation_cleanup AFTER DELETE ON public.members');
  });

  it('limits the owner-memory side of the raw-source check to the caller', () => {
    expect(rawGuard).toContain('r.owner_id=who');
    expect(rawGuard).toContain("r.evidence_kind IN ('original_text','ocr','summary')");
  });
});