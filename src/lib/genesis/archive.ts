import { z } from 'zod';

export const ARCHIVE_MIN_PAGES = 1;
export const ARCHIVE_MAX_PAGES = 51;
/** @deprecated Use ARCHIVE_MAX_PAGES; archives may have 1–51 pages. */
export const ARCHIVE_PAGES = ARCHIVE_MAX_PAGES;
export const ARCHIVE_MAX_PDF_BYTES = 40 * 1024 * 1024;
export const archiveRecordSchema = z.object({
  body: z.string().trim().min(1).max(10000),
  occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  page_from: z.number().int().min(1).max(ARCHIVE_MAX_PAGES),
  page_to: z.number().int().min(1).max(ARCHIVE_MAX_PAGES),
  claim_type: z.enum(['direct_quote', 'paraphrase', 'interpretation', 'hypothesis']),
  evidence_kind: z.enum(['original_text', 'ocr', 'summary', 'interpretation']),
  source_author: z.string().max(100).default(''),
  conflict_key: z.string().max(100).default(''),
  people: z.array(z.string().max(100)).max(20).default([]),
  topics: z.array(z.string().max(100)).max(20).default([]),
  media_unavailable: z.boolean().default(false),
}).refine(r => r.page_to >= r.page_from, 'Konec stran předchází začátku.');
export const archiveRecordsSchema = z.object({ records: z.array(archiveRecordSchema).max(3000) });
export const ocrSchema = z.object({ pages: z.array(z.object({ page: z.number().int().min(1).max(ARCHIVE_MAX_PAGES), text: z.string().max(10000), media_unavailable: z.boolean().default(false) })).min(ARCHIVE_MIN_PAGES).max(ARCHIVE_MAX_PAGES) }).refine(x => { const nums = x.pages.map(p => p.page).sort((a, b) => a - b); return nums.every((n, i) => n === i + 1); }, 'OCR musí obsahovat 1–51 stran očíslovaných souvisle od 1, každou právě jednou.');
export type ArchiveRecord = z.infer<typeof archiveRecordSchema>;
export function ocrRecords(input: unknown): ArchiveRecord[] {
  const ocr = ocrSchema.parse(input);
  return ocr.pages.filter(p => p.text.trim()).map(p => ({ body: p.text, occurred_on: null, page_from: p.page, page_to: p.page, claim_type: 'direct_quote', evidence_kind: 'ocr', source_author: '', conflict_key: '', people: [], topics: [], media_unavailable: p.media_unavailable }));
}

// Keep the source bytes intact; parsing only creates a derived, unverified layer.
export function parseOcrFile(text: string) {
  if (text.trimStart().startsWith('{')) return ocrSchema.parse(JSON.parse(text));
  const markers = [...text.matchAll(/^=+\s*STRANA\s+(\d+)\s*\/\s*(\d+)\s*=+\s*$/gm)];
  if (!markers.length || markers.some(m => Number(m[2]) !== markers.length)) throw new Error('OCR TXT musí mít značky STRANA n / N pro všech N stran (1–51).');
  return ocrSchema.parse({ pages: markers.map((marker, i) => {
    const start = (marker.index ?? 0) + marker[0].length;
    const body = text.slice(start, markers[i + 1]?.index ?? text.length).trim();
    return { page: Number(marker[1]), text: body, media_unavailable: /<M[eé]d[ií]a[^>]*vynech/iu.test(body) };
  }) });
}

const historicalPackageSchema = z.object({
  package: z.object({ source_pages: z.number().int().min(ARCHIVE_MIN_PAGES).max(ARCHIVE_MAX_PAGES) }),
  chronology: z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    date_range: z.string().optional(),
    pages: z.array(z.number().int().min(1).max(ARCHIVE_MAX_PAGES)).min(1),
    topics: z.array(z.string().max(100)).max(20),
    summary: z.string().trim().min(1).max(10000),
  })).max(3000),
}).refine(x => x.chronology.every(row => row.pages.every(pg => pg <= x.package.source_pages)), 'Strany chronologie nesmí přesáhnout source_pages.');

export function parseArchiveRecords(text: string): ArchiveRecord[] {
  const input: unknown = JSON.parse(text);
  const standard = archiveRecordsSchema.safeParse(input);
  if (standard.success) return standard.data.records;
  const historical = historicalPackageSchema.parse(input);
  // Unpaged patterns stay in the preserved JSON, never become invented page evidence.
  return historical.chronology.map(row => archiveRecordSchema.parse({
    body: row.summary, occurred_on: row.date ?? null,
    page_from: Math.min(...row.pages), page_to: Math.max(...row.pages),
    claim_type: 'paraphrase', evidence_kind: 'summary', topics: row.topics,
  }));
}