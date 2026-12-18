/** Pure, client-safe helpers for Genesis Intelligence (Mirror Logic, Emotional Processor, AI Clones). */
export type IntelligenceModule = 'mirror' | 'emotional' | 'clone';
export const moduleLabels: Record<IntelligenceModule, string> = { mirror: 'Mirror Logic', emotional: 'Emotional Processor', clone: 'AI klon (simulace)' };

export type IntelligenceOutput = {
  observable_facts: string[]; owner_perspective: string; other_perspective: string | null;
  interpretations: string[]; alternatives: string[]; uncertainty: string[]; assumptions: string[];
  quoted_emotions: string[]; unknowns: string[]; deescalation: string[]; boundaries: string[];
  safety_signals: string[]; clone_reply: string | null; cited_record_ids: string[];
};
export type Evidence = { record_id: string; pages: string; claim_type: string };
export type IntelligenceResult =
  | { kind: 'safety'; module: IntelligenceModule; contacts: typeof crisisContacts }
  | { kind: 'analysis'; module: IntelligenceModule; output: IntelligenceOutput; evidence: Evidence[]; record_ids: string[]; model: string; other_perspective_available: boolean; redactions: number; disclaimer: string };

export const AI_DISCLAIMER = 'Návrh AI, nikoli fakt. Nerozhoduje, kdo má pravdu, nepřiřazuje vinu a nestanovuje diagnózy.';
export const crisisContacts = [
  { label: 'Tísňové volání', phone: '112' },
  { label: 'Zdravotnická záchranná služba', phone: '155' },
  { label: 'Linka první psychické pomoci (nonstop)', phone: '116 123' },
  { label: 'Linka bezpečí (do 26 let)', phone: '116 111' },
] as const;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+|00)?\d[\d\s().-]{7,}\d/g;
/** Removes e-mail addresses and phone numbers before any text leaves the server for the model. */
export function redact(text: string) {
  let n = 0;
  const out = text.replace(EMAIL, () => { n++; return '[e-mail odstraněn]'; }).replace(PHONE, () => { n++; return '[telefon odstraněn]'; });
  return { text: out, count: n };
}

const CRISIS = [/zabij(u|e)\s+se/i, /zab[ií]t\s+se/i, /nechci\s+(u[zž]\s+)?([zž][ií]t|b[yý]t)/i, /sebevra[zž]d/i, /(ukon[cč]it|skon[cč]it)\s+(se\s+)?(sv[uů]j\s+)?[zž]ivot/i, /vz[ií]t\s+si\s+[zž]ivot/i, /chci\s+um[rř][ií]t/i, /bez\s+m[eě]\s+(v[aá]m\s+)?bude\s+l[eéií]p/i, /p[rř]ed[aá]vkovat/i, /u[zž]\s+tu\s+nebudu/i];
/** True when CURRENT user text contains a suicide-related statement. Used to route to a safety response instead of analysis — never a score. */
export function detectCrisis(text: string) { return CRISIS.some(r => r.test(text)); }

export const outputJsonSchema = {
  type: 'object', additionalProperties: false,
  required: ['observable_facts','owner_perspective','other_perspective','interpretations','alternatives','uncertainty','assumptions','quoted_emotions','unknowns','deescalation','boundaries','safety_signals','clone_reply','cited_record_ids'],
  properties: {
    observable_facts: { type: 'array', items: { type: 'string' } },
    owner_perspective: { type: 'string' },
    other_perspective: { type: ['string', 'null'] },
    interpretations: { type: 'array', items: { type: 'string' } },
    alternatives: { type: 'array', items: { type: 'string' } },
    uncertainty: { type: 'array', minItems: 1, items: { type: 'string' } },
    assumptions: { type: 'array', items: { type: 'string' } },
    quoted_emotions: { type: 'array', items: { type: 'string' } },
    unknowns: { type: 'array', items: { type: 'string' } },
    deescalation: { type: 'array', items: { type: 'string' } },
    boundaries: { type: 'array', items: { type: 'string' } },
    safety_signals: { type: 'array', items: { type: 'string' } },
    clone_reply: { type: ['string', 'null'] },
    cited_record_ids: { type: 'array', items: { type: 'string' } },
  },
} as const;

const BASE = `Jsi Genesis Intelligence, opatrný reflexní nástroj pro pár.
JAZYK — TVRDÝ POŽADAVEK: odpovídej VÝHRADNĚ česky, v jazyce uživatele. Všechna textová pole výstupu (včetně clone_reply, uncertainty a assumptions) piš česky. Nikdy nepoužívej slovenštinu ani jiný jazyk, ani když jsou záznamy nebo otázka v jiném jazyce; citace ze záznamů nech v původním znění, ale vlastní text vždy česky.
NEJISTOTA — TVRDÝ POŽADAVEK: pole uncertainty nikdy nevracej prázdné. Vždy vyplň aspoň jednu konkrétní položku česky: co přesně z dostupných záznamů nelze poznat a proč (např. chybějící záznamy, chybějící perspektiva partnera, neověřený typ tvrzení). Obecná fráze bez konkrétního důvodu nestačí.
Pevná pravidla: nikdy nerozhoduj, kdo má pravdu; nepřiřazuj vinu; nestanovuj diagnózy, klinické štítky, osobnostní skóre ani predikce chování; neodhaduj sebevražedné riziko číslem ani skóre.
Odděluj pozorovatelné skutečnosti (jen to, co v záznamech doslova stojí) od interpretací a hypotéz. Každý záznam má typ tvrzení (citace/parafráze/interpretace/hypotéza) — respektuj ho; parafrázi neprezentuj jako citaci.
Nepředstírej znalost perspektivy, která v datech chybí. Pokud se v textu objeví výroky o smrti, nebytí nebo sebevraždě, uveď je v safety_signals jako bezpečnostní signál (ne jako manipulaci) bez hodnocení.
Do cited_record_ids dávej jen ID ze vstupu. Nepoužitá pole vrať prázdná ([] nebo null) — výjimkou je uncertainty, které musí být vždy vyplněné konkrétně.`;
export const systemPrompts: Record<IntelligenceModule, string> = {
  mirror: `${BASE}\nÚkol (Mirror Logic): analyzuj vybrané záznamy. Vyplň observable_facts, owner_perspective (perspektiva autora záznamů, jak plyne z textu), other_perspective (jen pokud je v datech výslovně dostupná, jinak null), interpretations, alternatives, uncertainty, assumptions. clone_reply=null.`,
  emotional: `${BASE}\nÚkol (Emotional Processor): reflektuj text, který uživatel sám vybral. quoted_emotions = emoce výslovně pojmenované v textu (s krátkou citací); interpretations = možné nevyslovené emoce označené jako domněnka; unknowns = co z textu nelze poznat; deescalation = 2–4 klidné formulace v první osobě; boundaries = 1–3 respektující hranice. clone_reply=null, other_perspective=null.`,
  clone: `${BASE}\nÚkol (AI klon): jsi SIMULACE perspektivy přihlášeného uživatele, ne skutečný člověk a ne jeho souhlas. Odpověz do clone_reply krátce ČESKY v první osobě tak, jak by mohl uvažovat podle jeho VLASTNÍCH záznamů, s výslovnou nejistotou. Nikdy nemluv za partnera a nepiš zprávy určené k odeslání partnerovi. Vyplň také assumptions a uncertainty — uncertainty vždy aspoň jednou konkrétní českou položkou, nikdy prázdné pole. other_perspective=null.`,
};

export function formatRecordsForPrompt(records: { id: string; body: string; claim_type: string; occurred_on: string | null; page_from: number | null; page_to: number | null; sensitivity: string; context_role?: string; source_author?: string; evidence_kind?: string; certainty?: string }[]) {
  let redactions = 0;
  const text = records.map(r => { const red = redact(r.body); const author = redact(r.source_author ?? 'neuveden'); redactions += red.count + author.count; return `[${r.id}] typ=${r.claim_type}; datum=${r.occurred_on ?? 'neznámé'}; strany=${pagesOf(r)}; citlivost=${r.sensitivity}; kontext=${r.context_role ?? 'personal'}; evidence=${r.evidence_kind ?? 'summary'}; jistota=${r.certainty ?? 'unverified'}; autor výpovědi=${author.text}\nVztahový pracovní kontext není potvrzení druhého partnera. OCR je pomocné, citaci ověřuj v originálu; hypotézy nejsou fakta.\n${red.text}`; }).join('\n\n');
  return { text, redactions };
}
export function pagesOf(r: { page_from: number | null; page_to: number | null }) {
  if (!r.page_from) return 'bez strany';
  return r.page_to && r.page_to !== r.page_from ? `${r.page_from}–${r.page_to}` : String(r.page_from);
}
/** Server-side post-processing: never trust model for provenance or for a missing perspective. */
export function sanitizeOutput(o: IntelligenceOutput, allowedIds: string[], otherAvailable: boolean): IntelligenceOutput {
  const uncertainty = o.uncertainty.map(u => u.trim()).filter(Boolean);
  return { ...o, other_perspective: otherAvailable ? o.other_perspective : null, cited_record_ids: o.cited_record_ids.filter(id => allowedIds.includes(id)), uncertainty: uncertainty.length ? uncertainty : ['Z dostupných záznamů nelze spolehlivě určit víc — chybí dostatek ověřených údajů o situaci i o perspektivě druhého partnera.'] };
}