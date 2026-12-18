/** Pure, client-safe Historical Foundation helpers: batching, cursor paging, dedupe by primary refs, cost estimate. */
export type GateState = 'pending' | 'granted' | 'declined' | 'revoked';
export type MemberGates = { me: boolean; name: string; ai: boolean; clone_learning: boolean; historical_archive: GateState; shared_analysis: GateState };
export type RefKind = 'ocr_page' | 'summary_record' | 'message';
export type Ref = { kind: RefKind; id: string; page?: number | null };
export const FOUNDATION_TYPES = ['fact', 'preference', 'interpretation', 'emotion', 'contradiction', 'hypothesis'] as const;
export type FoundationType = typeof FOUNDATION_TYPES[number];
export type Candidate = { type: FoundationType; statement: string; confidence: 'low' | 'medium' | 'high'; refs: Ref[]; conflict_key: string; perspective: 'owner' | 'other' | 'both' | 'unknown'; safety: boolean; ocr_uncertain: boolean };
export const ARCHIVE_PAGES = 51;
export const PAGES_PER_BATCH = 5;
export const MESSAGES_PER_BATCH = 150;
export const gateLabels: Record<GateState, string> = { pending: 'čeká', granted: 'odsouhlaseno', declined: 'odmítnuto', revoked: 'odvoláno' };
export const VISUAL_NOTICE = 'Originální screenshoty (51 stran) nebyly vizuálně přečteny. Analýza vychází z OCR přepisu, který může chybovat; autoritativní je vždy originál.';

/** Gate transitions a member may make on their own row. */
export function nextGate(from: GateState, action: 'grant' | 'decline' | 'revoke'): GateState | null {
  if (action === 'grant') return 'granted';
  if (action === 'decline') return from === 'granted' ? null : 'declined';
  return from === 'granted' ? 'revoked' : null;
}
export const archiveReady = (me: MemberGates | undefined) => Boolean(me && me.ai && me.clone_learning && me.historical_archive === 'granted');
export const chatReady = (g: MemberGates[]) => g.length === 2 && g.every(m => m.ai && m.clone_learning);
export const jointReady = (g: MemberGates[]) => chatReady(g) && g.every(m => m.historical_archive === 'granted' && m.shared_analysis === 'granted');

/** Page batches covering exactly 1..51 with no gaps or overlaps. */
export function pageBatches(total = ARCHIVE_PAGES, size = PAGES_PER_BATCH): [number, number][] {
  const out: [number, number][] = [];
  for (let p = 1; p <= total; p += size) out.push([p, Math.min(total, p + size - 1)]);
  return out;
}
export type ChatCursor = { at: string; id: string } | null;
/** Keyset cursor over (created_at,id) ascending. */
export function nextCursor(rows: { id: string; created_at: string }[], size = MESSAGES_PER_BATCH): ChatCursor | 'done' {
  if (rows.length < size) return 'done';
  const last = rows[rows.length - 1]!; return { at: last.created_at, id: last.id };
}
export function estimateCalls(pages: number, messages: number) { return Math.ceil(pages / PAGES_PER_BATCH) + Math.ceil(messages / MESSAGES_PER_BATCH); }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const primaryKey = (refs: Ref[]) => refs.filter(r => r.kind !== 'summary_record').map(r => `${r.kind}:${r.id}`).sort().join('|');
/**
 * Merges candidates only when type, normalized statement AND primary refs match. Secondary summary refs are attached,
 * never counted as extra weight. Different statements and contradictions always stay separate.
 */
export function dedupe(cands: Candidate[]): Candidate[] {
  const map = new Map<string, Candidate>(); const out: Candidate[] = [];
  for (const c of cands) {
    const pk = primaryKey(c.refs);
    const key = pk ? `${c.type}#${norm(c.statement)}#${pk}` : `${c.type}#${norm(c.statement)}#S:${c.refs.map(r => r.id).sort().join('|')}`;
    const prev = map.get(key);
    if (prev) { for (const r of c.refs) if (!prev.refs.some(x => x.kind === r.kind && x.id === r.id)) prev.refs.push(r); prev.safety ||= c.safety; continue; }
    const copy = { ...c, refs: [...c.refs] }; map.set(key, copy); out.push(copy);
  }
  return out;
}
/** Model output is trusted for nothing but text: refs must exist in the batch; uncertain types forced low. */
export function sanitizeCandidates(raw: { type: string; statement: string; confidence: string; ref_ids: string[]; conflict_key: string; perspective: string; safety: boolean }[], allowed: Map<string, Ref & { uncertain?: boolean }>): Candidate[] {
  const out: Candidate[] = [];
  for (const r of raw.slice(0, 60)) {
    if (!(FOUNDATION_TYPES as readonly string[]).includes(r.type)) continue;
    const refs = [...new Set(r.ref_ids)].map(id => allowed.get(id)).filter((x): x is Ref & { uncertain?: boolean } => Boolean(x));
    const statement = r.statement.trim().slice(0, 2000);
    if (!refs.length || !statement) continue;
    const type = r.type as FoundationType; const ocr_uncertain = refs.some(x => x.uncertain);
    const weak = type === 'interpretation' || type === 'emotion' || type === 'contradiction' || type === 'hypothesis' || ocr_uncertain;
    out.push({ type, statement, confidence: weak ? 'low' : r.confidence === 'high' || r.confidence === 'medium' ? r.confidence : 'low', refs: refs.map(({ kind, id, page }) => ({ kind, id, page: page ?? null })), conflict_key: r.conflict_key.slice(0, 100), perspective: (['owner', 'other', 'both'] as const).find(p => p === r.perspective) ?? 'unknown', safety: Boolean(r.safety), ocr_uncertain });
  }
  return out;
}
export const candidateJsonSchema = {
  type: 'object', additionalProperties: false, required: ['candidates'],
  properties: { candidates: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type', 'statement', 'confidence', 'ref_ids', 'conflict_key', 'perspective', 'safety'], properties: {
    type: { type: 'string', enum: [...FOUNDATION_TYPES] }, statement: { type: 'string' }, confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    ref_ids: { type: 'array', items: { type: 'string' } }, conflict_key: { type: 'string' }, perspective: { type: 'string', enum: ['owner', 'other', 'both', 'unknown'] }, safety: { type: 'boolean' } } } } },
} as const;
export const foundationPrompt = `Jsi Genesis Historical Foundation. Z dodaných úryvků navrhni stručné poznatky o komunikačních vzorcích OBOU stran symetricky. Typy: fact (jen doslova doložené), preference, interpretation, emotion, hypothesis, contradiction. Interpretace, emoce a motivy nikdy nepodávej jako fakt. Odlišné výroky neslučuj; rozpory = dva záznamy contradiction se stejným conflict_key. Každý poznatek cituje ref_ids ze vstupu. Archiv je jednostranně dodaný jedním partnerem, OCR může chybovat – nečitelný text nedomýšlej. Souhrny jsou sekundární, nikdy nepřeváží přímý text. Žádné diagnózy, nálepky, skóre, vina ani předpovědi. Výroky o smrti či sebevraždě označ safety=true jako bezpečnostní signál, nikdy jako manipulaci. Nevydávej se za žádného člověka. Odpovídej výhradně česky, nikdy slovensky ani jiným jazykem.`;