import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { ARCHIVE_MIN_PAGES, ARCHIVE_MAX_PAGES, ARCHIVE_MAX_PDF_BYTES, parseArchiveRecords, parseOcrFile, ocrRecords, type ArchiveRecord } from './archive';

const uuid = z.string().uuid();
export const uploadArchive = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((x: unknown) => {
  if (!(x instanceof FormData)) throw new Error('Chybí importní soubory.');
  return x;
}).handler(async ({ data, context }) => {
  const { supabase, userId } = context;
  const sourceId = uuid.parse(data.get('sourceId'));
  const previousRaw = data.get('previousId');
  const previousId = typeof previousRaw === 'string' && previousRaw ? uuid.parse(previousRaw) : null;
  const { data: consent } = await supabase.from('consents').select('accepted').eq('user_id', userId).maybeSingle();
  if (!consent?.accepted) throw new Error('Potvrďte vlastní souhlas s ukládáním.');
  const { data: existing } = await supabase.from('memory_sources').select('id').eq('id', sourceId).eq('owner_id', userId).maybeSingle();
  if (existing) return { sourceId: existing.id };
  const original = data.get('pdf');
  if (!(original instanceof File) || original.size < 8 || original.size > ARCHIVE_MAX_PDF_BYTES) throw new Error('Vyberte originální PDF do 40 MB.');
  const bytes = new Uint8Array(await original.arrayBuffer());
  const { PDFDocument } = await import('pdf-lib');
  try {
    const pdf = await PDFDocument.load(bytes);
    const pageCount = pdf.getPageCount(); if (pageCount < ARCHIVE_MIN_PAGES || pageCount > ARCHIVE_MAX_PAGES) throw new Error('pages');
  } catch { throw new Error('Originální PDF musí být čitelné, nešifrované a mít 1–51 stran.'); }
  const files: { kind: string; path: string; bytes: Uint8Array; mime: string }[] = [{ kind: 'pdf', path: `${userId}/${sourceId}/original.pdf`, bytes, mime: 'application/pdf' }];
  const records: ArchiveRecord[] = [];
  for (const kind of ['ocr', 'records'] as const) {
    const file = data.get(kind);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.size > 10 * 1024 * 1024) throw new Error('Přepis nebo záznamy mohou mít nejvýše 10 MB.');
    const text = await file.text();
    const isJson = kind === 'records' || text.trimStart().startsWith('{');
    try { records.push(...(kind === 'ocr' ? ocrRecords(parseOcrFile(text)) : parseArchiveRecords(text))); }
    catch { throw new Error(kind === 'ocr' ? 'OCR TXT nebo JSON musí obsahovat 1–51 jedinečných očíslovaných stran souvisle od 1, text do 10 000 znaků na stranu.' : 'Záznamy JSON nemají platnou provenienci nebo čísla stran 1–51.'); }
    files.push({ kind, path: `${userId}/${sourceId}/${kind}.${isJson ? 'json' : 'txt'}`, bytes: new Uint8Array(await file.arrayBuffer()), mime: isJson ? 'application/json' : 'text/plain' });
  }
  for (const kind of ['history_markdown', 'readme'] as const) {
    const file = data.get(kind);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.size > 1024 * 1024) throw new Error('Doprovodný dokument může mít nejvýše 1 MB.');
    if (!file.name.toLowerCase().endsWith('.md')) throw new Error('Doprovodné dokumenty musí být Markdown.');
    files.push({ kind, path: `${userId}/${sourceId}/${kind}.md`, bytes: new Uint8Array(await file.arrayBuffer()), mime: 'text/markdown' });
  }
  if (records.length > 3000) throw new Error('Import může obsahovat nejvýše 3 000 záznamů.');
  const uploaded: string[] = [];
  const artifacts: { kind: string; path: string; sha256: string }[] = [];
  try {
    for (const file of files) {
      const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(file.bytes)))).map(n => n.toString(16).padStart(2, '0')).join('');
      const { error } = await supabase.storage.from('genesis-archives').upload(file.path, file.bytes, { contentType: file.mime, upsert: false });
      if (error) throw new Error('Soukromý soubor se nepodařilo uložit.');
      uploaded.push(file.path); artifacts.push({ kind: file.kind, path: file.path, sha256 });
    }
    const { error } = await supabase.rpc('genesis_import_archive_package', { source_uuid: sourceId, artifacts, records, working: data.get('working') === 'true', ...(previousId ? { previous_uuid: previousId } : {}) });
    if (error) throw new Error('Záznamy importu se nepodařilo uložit.');
    return { sourceId };
  } catch (error) {
    if (uploaded.length) {
      const { error: cleanupError } = await supabase.storage.from('genesis-archives').remove(uploaded);
      if (cleanupError) throw new Error('Import nebyl dokončen. Soukromé zbytky souborů odstraníte bezpečným výmazem v Nastavení.');
    }
    throw error;
  }
});
export const archiveLink = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((x: unknown) => z.object({ artifactId: uuid, page: z.number().int().min(1).max(ARCHIVE_MAX_PAGES).default(1) }).parse(x)).handler(async ({ data, context }) => {
  const { data: artifact } = await context.supabase.from('memory_artifacts').select('object_path,kind').eq('id', data.artifactId).eq('owner_id', context.userId).maybeSingle();
  if (!artifact) throw new Error('Soubor není dostupný.');
  const { data: link, error } = await context.supabase.storage.from('genesis-archives').createSignedUrl(artifact.object_path, 60);
  if (error || !link) throw new Error('Originál není dostupný; zkontrolujte stav importu.');
  return { url: link.signedUrl + (artifact.kind === 'pdf' ? `#page=${data.page}` : '') };
});
export const deleteMemorySource = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((x: unknown) => z.object({ sourceId: uuid }).parse(x)).handler(async ({ data, context }) => {
  const { data: source } = await context.supabase.from('memory_sources').select('id').eq('id', data.sourceId).eq('owner_id', context.userId).maybeSingle();
  if (!source) return;
  const { removeArchiveFolder } = await import('./archive-storage.server');
  await removeArchiveFolder(context.supabase, `${context.userId}/${source.id}`);
  const { error } = await context.supabase.from('memory_sources').delete().eq('id', source.id).eq('owner_id', context.userId);
  if (error) throw new Error('Výmaz zdroje nebyl dokončen; bezpečně jej opakujte.');
});
export const deleteGenesisData = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { removeArchiveFolder } = await import('./archive-storage.server');
  await removeArchiveFolder(context.supabase, context.userId);
  const { error } = await context.supabase.rpc('genesis_delete_data');
  if (error) throw new Error('Výmaz dat nebyl dokončen; bezpečně jej opakujte.');
});