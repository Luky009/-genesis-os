/** Pure, client-safe helpers for Clone Learning v1 (user-triggered batch over shared chat). */
export const INSIGHT_TYPES = ['fact', 'preference', 'interpretation', 'emotion', 'contradiction'] as const;
export type InsightType = typeof INSIGHT_TYPES[number];
export type Confidence = 'low' | 'medium' | 'high';
export type RawInsight = { type: string; statement: string; confidence: string; entry_ids: string[]; conflict_key: string };
export type SourceMessage = { id: string; owner_id: string; created_at: string };
export type Insight = { type: InsightType; statement: string; confidence: Confidence; certainty: 'unverified'; entry_ids: string[]; conflict_key: string; authors: string[]; occurred_on: string };
export const MAX_LEARNING_MESSAGES = 50;
export const LEARNING_DISCLAIMER = 'AI návrh – simulace perspektivy vlastníka, ne výpověď ani souhlas druhého člověka. Interpretace a emoce nejsou ověřená fakta.';
export const insightLabels: Record<InsightType, string> = { fact: 'Fakt (neověřený)', preference: 'Preference', interpretation: 'Interpretace', emotion: 'Emoce', contradiction: 'Rozpor' };

export type ConsentRow = { accepted: boolean; ai: boolean; clone_learning: boolean } | null | undefined;
/** Learning requires exactly two members, each with accepted+ai+clone_learning. */
export function bothConsented(rows: ConsentRow[]) { return rows.length === 2 && rows.every(r => Boolean(r?.accepted && r.ai && r.clone_learning)); }

/** Interpretations, emotions and contradictions are never verified and always low confidence. */
export function forcedConfidence(type: InsightType, c: string): Confidence {
  if (type === 'interpretation' || type === 'emotion' || type === 'contradiction') return 'low';
  return c === 'medium' || c === 'high' ? c : 'low';
}

/** Drops unknown types and any entry id the server did not supply; provenance comes from source messages only. */
export function sanitizeInsights(raw: RawInsight[], messages: SourceMessage[], authorName: (ownerId: string) => string): Insight[] {
  const byId = new Map(messages.map(m => [m.id, m]));
  const out: Insight[] = [];
  for (const r of raw.slice(0, 40)) {
    if (!(INSIGHT_TYPES as readonly string[]).includes(r.type)) continue;
    const type = r.type as InsightType;
    const ids = [...new Set(r.entry_ids)].filter(id => byId.has(id));
    const statement = r.statement.trim().slice(0, 2000);
    if (!ids.length || !statement) continue;
    const src = ids.map(id => byId.get(id)!);
    out.push({ type, statement, confidence: forcedConfidence(type, r.confidence), certainty: 'unverified', entry_ids: ids, conflict_key: r.conflict_key.slice(0, 100), authors: [...new Set(src.map(m => authorName(m.owner_id)))], occurred_on: src.map(m => m.created_at).sort().at(-1)!.slice(0, 10) });
  }
  return out;
}

export const insightJsonSchema = {
  type: 'object', additionalProperties: false, required: ['insights'],
  properties: { insights: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type', 'statement', 'confidence', 'entry_ids', 'conflict_key'], properties: {
    type: { type: 'string', enum: [...INSIGHT_TYPES] }, statement: { type: 'string' }, confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    entry_ids: { type: 'array', items: { type: 'string' } }, conflict_key: { type: 'string' } } } } },
} as const;

export const learningPrompt = `Jsi Genesis Clone Learning. Ze sdílených zpráv páru navrhni stručné poznatky o perspektivě, preferencích a komunikaci. Typy: fact (jen doslova doložené), preference, interpretation, emotion, contradiction. Interpretace a emoce nikdy nepodávej jako fakt. Když si dva výroky odporují, vytvoř dva záznamy typu contradiction se stejným conflict_key (krátký slug) – nerozhoduj, který platí. Každý poznatek musí citovat entry_ids ze vstupu. Žádné diagnózy, skóre, určování viny ani předpovědi. Nevydávej se za žádného člověka. Výroky o sebepoškození nikdy neoznačuj za manipulaci. Odpovídej výhradně česky, nikdy slovensky ani jiným jazykem.`;