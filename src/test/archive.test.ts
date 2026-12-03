import { describe, expect, it } from 'vitest';
import { ARCHIVE_PAGES, ARCHIVE_MAX_PDF_BYTES, archiveRecordsSchema, ocrRecords, ocrSchema, parseOcrFile, parseArchiveRecords } from '@/lib/genesis/archive';
describe('archive import provenance', () => {
  const pages = Array.from({length:51},(_,i)=>({page:i+1,text:i===3?'synthetic text':'',media_unavailable:i===3}));
  it('requires exactly 51 unique OCR source pages', () => {
    expect(ARCHIVE_PAGES).toBe(51);
    expect(ocrSchema.safeParse({pages:pages.slice(0,50)}).success).toBe(false);
    expect(ocrSchema.safeParse({pages:[...pages.slice(0,50),pages[0]]}).success).toBe(false);
    expect(ocrSchema.safeParse({pages}).success).toBe(true);
  });
  it('does not invent missing OCR text or turn it into verified original evidence', () => {
    expect(ocrRecords({pages})).toEqual([{body:'synthetic text',occurred_on:null,page_from:4,page_to:4,claim_type:'direct_quote',evidence_kind:'ocr',source_author:'',conflict_key:'',people:[],topics:[],media_unavailable:true}]);
  });
  it('retains explicit authorship and conflict versions with valid source pages', () => {
    const row={body:'synthetic',page_from:3,page_to:4,claim_type:'paraphrase',evidence_kind:'summary',source_author:'Person A',conflict_key:'event-1'};
    const r=archiveRecordsSchema.parse({records:[row]}).records[0];
    expect(r?.source_author).toBe('Person A'); expect(r?.conflict_key).toBe('event-1');
    expect(archiveRecordsSchema.safeParse({records:[{...row,page_to:52}]}).success).toBe(false);
    expect(archiveRecordsSchema.safeParse({records:[{...row,page_to:2}]}).success).toBe(false);
  });
  it('accepts the original PDF size within the explicit 40 MB limit', () => {
    expect(ARCHIVE_MAX_PDF_BYTES).toBe(41943040);
    expect(39281867).toBeLessThanOrEqual(ARCHIVE_MAX_PDF_BYTES);
  });
  it('parses all 51 TXT pages without losing page boundaries or unavailable media', () => {
    const txt = Array.from({length:51}, (_,i) => `================== STRANA ${String(i+1).padStart(2,'0')} / 51 ==================\n${i === 50 ? '<Média vynechány>' : 'synthetic text'}\n`).join('\n');
    const parsed = parseOcrFile(txt);
    expect(parsed.pages).toHaveLength(51);
    expect(parsed.pages[50]).toEqual({page:51,text:'<Média vynechány>',media_unavailable:true});
    expect(() => parseOcrFile(txt.replace('STRANA 51', 'STRANA 50'))).toThrow();
  });
  it('keeps historical chronology as unverified paraphrases and never invents pages for patterns', () => {
    const input = {package:{source_pages:51},chronology:[{date_range:'2026-08-24/2026-08-26',pages:[3,7],topics:['synthetic'],summary:'Synthetic summary'}],observed_patterns:{bara:['unpaged hypothesis']}};
    const rows = parseArchiveRecords(JSON.stringify(input));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({occurred_on:null,page_from:3,page_to:7,claim_type:'paraphrase',evidence_kind:'summary',source_author:''});
    expect(() => parseArchiveRecords(JSON.stringify({...input,package:{source_pages:50}}))).toThrow();
  });
});