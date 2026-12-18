import { useRef, useState, type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Upload, Archive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { uploadArchive } from '@/lib/genesis/archive.functions';
import { ARCHIVE_MAX_PDF_BYTES, parseArchiveRecords, parseOcrFile } from '@/lib/genesis/archive';
import { toast } from 'sonner';

export function ArchiveImport({ consented, sources, onSaved }: { consented: boolean; sources: { id: string; title: string }[]; onSaved: () => Promise<unknown> }) {
  const upload = useServerFn(uploadArchive);
  const form = useRef<HTMLFormElement>(null);
  const request = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [preview, setPreview] = useState('Žádné soubory nejsou vybrány.');
  async function inspect() {
    request.current = null;
    if (!form.current) return;
    const d = new FormData(form.current);
    const pdf = d.get('pdf');
    let count = 0; let pages = 0;
    try {
      const ocr = d.get('ocr'); const records = d.get('records');
      if (pdf instanceof File && pdf.size > ARCHIVE_MAX_PDF_BYTES) throw new Error('PDF přesahuje 40 MB.');
      if (ocr instanceof File && ocr.size) { const parsed = parseOcrFile(await ocr.text()); pages = parsed.pages.length; count += parsed.pages.filter(p => p.text.trim()).length; }
      if (records instanceof File && records.size) count += parseArchiveRecords(await records.text()).length;
      setPreview(pdf instanceof File && pdf.size ? `${pdf.name} · ${(pdf.size / 1024 / 1024).toFixed(1)} MB · ${pages} OCR stran · ${count} textových záznamů. Originál dosud není uložen.` : 'Čeká na nahrání originálního archivu');
    } catch { setPreview('Přepis nebo strukturované záznamy nejsou platné. Nic není importováno.'); }
  }
  function template(kind: 'ocr' | 'records') {
    const value = kind === 'ocr' ? { pages: Array.from({ length: 13 }, (_, i) => ({ page: i + 1, text: '', media_unavailable: false })) } : { records: [], schema: { body: 'string', page_from: '1–51', page_to: '1–51', occurred_on: 'YYYY-MM-DD nebo null', claim_type: 'direct_quote | paraphrase | interpretation | hypothesis', evidence_kind: 'original_text | ocr | summary | interpretation', source_author: 'autor výpovědi (ne dodavatel)', conflict_key: 'společný klíč konfliktních verzí', people: [], topics: [], media_unavailable: false } };
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `genesis-${kind}-schema.json`; a.click(); URL.revokeObjectURL(url);
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!form.current || busy || !confirm || !consented) return;
    const data = new FormData(form.current);
    request.current ??= crypto.randomUUID();
    data.set('sourceId', request.current); data.set('working', String(working));
    setBusy(true);
    try { await upload({ data }); await onSaved(); form.current.reset(); request.current = null; setConfirm(false); setPreview('Žádné soubory nejsou vybrány pro další import.'); toast.success('Originál uložen. Texty zůstávají neověřené, dokud je nezkontrolujete.'); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Import nebyl dokončen.'); }
    finally { setBusy(false); }
  }
  return <section className='content-section'>
    <h2><Archive size={18} /> Archiv Bára × Lukáš · soukromý import</h2>
    <p>Jednostranně dodaný pracovní kontext. Není to potvrzení Báry ani povolení zpřístupnit jí data. Originál může mít 1–51 stran; OCR není ověřená citace.</p>
    <form ref={form} onSubmit={e => void submit(e)} className='form-stack mt-4'>
      <label className='field'><span>Originální PDF · 1–51 stran, nejvýše 40 MB</span><Input name='pdf' type='file' accept='application/pdf' required disabled={busy} onChange={() => void inspect()} /></label>
      <label className='field'><span>OCR po stranách · TXT nebo JSON, volitelné</span><Input name='ocr' type='file' accept='text/plain,application/json,.txt,.json' disabled={busy} onChange={() => void inspect()} /></label>
      <label className='field'><span>Strukturované záznamy s proveniencí · JSON, volitelné</span><Input name='records' type='file' accept='application/json,.json' disabled={busy} onChange={() => void inspect()} /></label>
      <label className='field'><span>Historická paměť · Markdown, volitelné</span><Input name='history_markdown' type='file' accept='.md,text/markdown' disabled={busy} onChange={() => void inspect()} /></label>
      <label className='field'><span>README importu · Markdown, volitelné</span><Input name='readme' type='file' accept='.md,text/markdown' disabled={busy} onChange={() => void inspect()} /></label>
      <label className='field'><span>Předchozí verze · původní soubory zůstanou zachované</span><select name='previousId' className='h-10 border rounded-md bg-background px-2' disabled={busy}><option value=''>Nový zdroj</option>{sources.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      <div className='flex flex-wrap gap-2'><Button type='button' variant='outline' onClick={() => template('ocr')}>Stáhnout prázdné OCR schéma</Button><Button type='button' variant='outline' onClick={() => template('records')}>Stáhnout schéma záznamů</Button></div>
      <p role='status' className='text-sm text-muted-foreground break-words'>{preview}</p>
      <label className='checkbox-line'><input type='checkbox' checked={working} onChange={e => setWorking(e.target.checked)} disabled={busy} /><span>Výchozí společný vztahový pracovní kontext · přístup zůstává pouze mně</span></label>
      <label className='checkbox-line'><input type='checkbox' checked={confirm} onChange={e => setConfirm(e.target.checked)} disabled={busy} required /><span>Tyto soubory dodávám já do svého účtu. Původ, autorství a nejistota zůstávají zachované.</span></label>
      <Button type='submit' disabled={!consented || !confirm || busy}><Upload />{busy ? 'Ověřuji a ukládám…' : 'Ověřit a importovat soukromě'}</Button>
    </form>
  </section>;
}