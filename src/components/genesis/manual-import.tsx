import { useState } from 'react';
import { Check, Fingerprint, LockKeyhole, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { redact } from '@/lib/genesis/domain';
import { importedEntry, certaintyOptions, type ImportDraft, type Certainty } from '@/lib/genesis/inventory';
import { useGenesis } from './provider';
import { DataInventory } from './inventory';

export function ManualImport() {
  const g = useGenesis();
  const [text, setText] = useState('');
  const [source, setSource] = useState('Vložený vlastní text');
  const [items, setItems] = useState<ImportDraft[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  function update(i: number, patch: Partial<ImportDraft>) { setItems(list => list.map((item, n) => n === i ? { ...item, ...patch } : item)); setConsent(false); }
  async function file(f: File | undefined) {
    if (!f) return;
    if (f.size > 1000000) { toast.error('Limit je 1 MB.'); return; }
    if (!/\.(txt|md|csv)$/i.test(f.name)) { toast.error('Podporujeme TXT, MD a CSV.'); return; }
    try { const value = await f.text(); if (value.length > 10000) { toast.error('Text může mít nejvýše 10 000 znaků.'); return; } setText(value); setSource(f.name); setItems([]); setConsent(false); } catch { toast.error('Soubor se nepodařilo přečíst.'); }
  }
  async function save() {
    if (!g.user || !g.data?.consent?.accepted || !consent || !selected.length) return;
    const userId = g.user.id;
    setBusy(true);
    const ok = await g.run(async () => {
      const rows = selected.map(i => { const item = items[i]; if (!item) throw new Error('Položka není dostupná.'); return importedEntry(item, userId, consent); });
      const { error } = await supabase.from('entries').insert([...rows, { kind: 'import', title: 'Schválení importu', body: `Vybráno ${rows.length} položek; vlastní souhlas potvrzen.`, owner_id: userId, shared: false, couple_id: null, payload: { count: rows.length, consent: 'vlastník potvrdil' } }]);
      if (error) throw error;
    }, 'Vybrané položky jsou uloženy soukromě.');
    setBusy(false);
    if (ok) { setText(''); setItems([]); setSelected([]); setConsent(false); }
  }
  return <div className='import-layout'><div className='form-stack'>
    <div className='import-stages'><span className='current'><LockKeyhole size={15}/> Soukromý import</span><span>Návrh sdílení ≠ sdílení</span><span>Sdílení až ve vzpomínkách</span></div>
    <label className='field'><span>Vlastní poznámky nebo text</span><Textarea rows={7} value={text} maxLength={10000} onChange={e => { setText(e.target.value); setItems([]); setConsent(false); }}/></label>
    <div className='import-upload'><Upload size={22}/><label className='field'><span>Textový soubor · TXT, MD, CSV · max. 1 MB a 10 000 znaků</span><Input type='file' accept='.txt,.md,.csv' onChange={e => void file(e.target.files?.[0])}/></label></div>
    <label className='field'><span>Název zdroje</span><Input value={source} maxLength={200} onChange={e => setSource(e.target.value)}/></label>
    <Button variant='outline' disabled={!text.trim() || !source.trim()} onClick={() => { setItems(redact(text).split(/\n\s*\n/).map(t => t.trim()).filter(Boolean).map(body => ({ body, source, date: '', certainty: 'neověřeno', sensitivity: 'citlivá', proposed: false }))); setSelected([]); setConsent(false); }}><Fingerprint/>Připravit redigovaný náhled</Button>
    <p className='text-muted-foreground text-sm'>E-maily a telefonní čísla redigujeme automaticky. Další citlivé údaje zkontrolujte ručně. Každá položka je váš vlastní záznam, ne diagnóza ani profil druhého člověka.</p>
    {items.map((item, i) => <article className='import-item' key={i}>
      <div className='section-heading'><label className='checkbox-line'><input type='checkbox' disabled={busy} checked={selected.includes(i)} onChange={e => { setSelected(e.target.checked ? [...selected, i] : selected.filter(n => n !== i)); setConsent(false); }}/>Položka {String(i + 1).padStart(2, '0')}</label><span className='small-label'><LockKeyhole size={13}/>{item.proposed ? 'Návrh · soukromé' : 'Soukromý import'}</span></div>
      <Textarea aria-label={`Text položky ${i + 1}`} value={item.body} rows={4} maxLength={10000} onChange={e => update(i, { body: e.target.value })}/>
      <div className='import-metadata'>
        <label className='field'><span>Zdroj</span><Input value={item.source} maxLength={200} onChange={e => update(i, { source: e.target.value })}/></label>
        <label className='field'><span>Datum zdroje · volitelné</span><Input type='date' value={item.date} onChange={e => update(i, { date: e.target.value })}/></label>
        <label className='field'><span>Jistota</span><Select value={item.certainty} onValueChange={value => update(i, { certainty: value as Certainty })}><SelectTrigger className='w-full'><SelectValue/></SelectTrigger><SelectContent>{certaintyOptions.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></label>
        <label className='field'><span>Citlivost</span><Select value={item.sensitivity} onValueChange={value => update(i, { sensitivity: value === 'běžná' ? 'běžná' : 'citlivá' })}><SelectTrigger className='w-full'><SelectValue/></SelectTrigger><SelectContent><SelectItem value='běžná'>Běžná</SelectItem><SelectItem value='citlivá'>Citlivá</SelectItem></SelectContent></Select></label>
      </div>
      <p className='small-label'>Autor záznamu: {g.data?.profile?.display_name || 'Vy'} · Souhlas: {consent && selected.includes(i) ? 'vlastní potvrzení připraveno' : 'čeká na vaše potvrzení'}</p>
      <label className='checkbox-line'><input type='checkbox' checked={item.proposed} onChange={e => update(i, { proposed: e.target.checked })}/>Označit jako návrh k pozdějšímu sdílení. Partner jej zatím neuvidí.</label>
    </article>)}
    {items.length > 0 && <><label className='checkbox-line'><input type='checkbox' checked={consent} onChange={e => setConsent(e.target.checked)}/><span>Schvaluji pouze vlastní vybrané záznamy a jejich metadata. Odstranil/a jsem cizí údaje bez souhlasu. Neukládám profil ani data za Báru nebo jiného člověka. Souhlasím se soukromým uložením.</span></label><Button disabled={busy || !consent || !selected.length || selected.some(i => !items[i]?.body.trim() || !items[i]?.source.trim())} onClick={() => void save()}>{busy ? 'Ukládám…' : `Soukromě uložit ${selected.length} položek`}<Check/></Button></>}
  </div><aside><DataInventory/><div className='import-privacy'><ShieldNote/></div></aside></div>;
}
function ShieldNote() { return <><LockKeyhole size={20}/><h3>Vlastní účet. Vlastní souhlas.</h3><p>Bára schvaluje svůj profil a data sama ze svého účtu. Návrh sdílení se nikdy neodesílá automaticky.</p></>; }