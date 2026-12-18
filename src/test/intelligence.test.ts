import { describe, it, expect } from 'vitest';
import { detectCrisis, redact, sanitizeOutput, formatRecordsForPrompt, systemPrompts, type IntelligenceOutput } from '@/lib/genesis/intelligence';
const base: IntelligenceOutput = { observable_facts: [], owner_perspective: '', other_perspective: 'vymyšlená perspektiva', interpretations: [], alternatives: [], uncertainty: [], assumptions: [], quoted_emotions: [], unknowns: [], deescalation: [], boundaries: [], safety_signals: [], clone_reply: null, cited_record_ids: ['a', 'cizi'] };
describe('intelligence safety rules', () => {
  it('redacts e-mail and phone before model call', () => {
    const r = redact('piš na bara@example.cz nebo +420 777 123 456');
    expect(r.text).not.toContain('example.cz'); expect(r.text).not.toContain('777'); expect(r.count).toBe(2);
  });
  it('redacts inside memory records sent to the model', () => {
    const f = formatRecordsForPrompt([{ id: 'a', body: 'volej 603 111 222', claim_type: 'paraphrase', occurred_on: null, page_from: 3, page_to: null, sensitivity: 'sensitive' }]);
    expect(f.text).not.toContain('603'); expect(f.redactions).toBe(1);
  });
  it('routes current suicide statements to safety, not analysis', () => {
    expect(detectCrisis('Už nechci žít')).toBe(true);
    expect(detectCrisis('bez mě bude líp')).toBe(true);
    expect(detectCrisis('Jsem dnes unavená a smutná')).toBe(false);
  });
  it('never returns an invented missing perspective and drops foreign record ids', () => {
    const s = sanitizeOutput(base, ['a'], false);
    expect(s.other_perspective).toBeNull(); expect(s.cited_record_ids).toEqual(['a']);
  });
  it('never returns empty uncertainty', () => {
    const s = sanitizeOutput(base, ['a'], false);
    expect(s.uncertainty.length).toBeGreaterThan(0); expect(s.uncertainty[0]).toContain('nelze');
    const kept = sanitizeOutput({ ...base, uncertainty: ['Chybí záznamy partnera.'] }, ['a'], false);
    expect(kept.uncertainty).toEqual(['Chybí záznamy partnera.']);
  });
  it('prompts hard-require Czech and concrete uncertainty', () => {
    for (const p of Object.values(systemPrompts)) {
      expect(p).toContain('VÝHRADNĚ česky'); expect(p).toContain('Nikdy nepoužívej slovenštinu');
      expect(p).toContain('uncertainty nikdy nevracej prázdné');
    }
  });
});