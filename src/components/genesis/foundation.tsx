import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Archive, Pause, Play, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { foundationBatch } from '@/lib/genesis/foundation.functions';
import { ARCHIVE_PAGES, VISUAL_NOTICE, archiveReady, chatReady, dedupe, estimateCalls, gateLabels, jointReady, nextGate, pageBatches, type Candidate, type ChatCursor, type GateState, type MemberGates } from '@/lib/genesis/foundation';
import { insightLabels } from '@/lib/genesis/clone-learning';
import { useGenesis } from './provider';
import { updateOwnConsent } from '@/lib/genesis/consent-update';

const GATES = {
  historical_archive: { title: 'Zpracování historického archivu', text: 'Archiv („Poslední chat.pdf“, 51 stran, OCR přepis, historická paměť JSON/MD) dodal jednostranně Lukáš. Není společně ověřený, není vaším osobním profilem ani potvrzenou vzpomínkou. Souhlas povoluje AI analýzu archivu pro vztahový pracovní kontext. Každý člen rozhoduje sám; lze odmítnout nebo kdykoli odvolat – nové zpracování se zastaví, už uložené soukromé poznatky zůstanou jen jejich vlastníkovi.' },
  shared_analysis: { title: 'Společné zpřístupnění výsledné analýzy', text: 'Povoluje, aby výsledek analýzy (ne archiv samotný) mohl být zpřístupněn oběma. Bez souhlasu obou zůstává vše soukromé. Odvolání zastaví další sdílení.' },
} as const;
type GateKey = keyof typeof GATES;
const labels: Record<string, string> = { ...insightLabels, hypothesis: 'Hypotéza' };

export function FoundationPanel({ uid, consentOnly = false }: { uid: string; consentOnly?: boolean }) {
  const identity = useGenesis(); const own = Boolean(identity.user?.id === uid && identity.pair);
  const [savingGate, setSavingGate] = useState(false); const gateLock = useRef(false);
  const qc = useQueryClient(); const batch = useServerFn(foundationBatch);
  const gates = useQuery({ queryKey: ['genesis', uid, 'foundation-gates'], enabled: own, queryFn: async () => {
    const { data, error } = await supabase.rpc('genesis_foundation_gates' as never);
    const report = await supabase.from('shared_foundation_reports' as never).select('id').limit(0);
    const comments = await supabase.from('shared_foundation_comments' as never).select('id').limit(0);
    const failure = error ?? report.error ?? comments.error;
    if (failure) throw new Error(['PGRST202','PGRST204','PGRST205','42883','42P01','42703'].includes(failure.code) ? 'migration-pending' : 'unavailable');
    return (data ?? []) as unknown as MemberGates[];
  }, retry: false, refetchInterval: 30000, refetchOnWindowFocus: true });
  const [cands, setCands] = useState<Candidate[]>([]); const [pick, setPick] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false); const [step, setStep] = useState(0); const [cursor, setCursor] = useState<ChatCursor | 'done'>(null); const stop = useRef(false); const [mode, setMode] = useState<'private' | 'joint'>('private');
  const plan = pageBatches();
  const g = gates.data ?? []; const me = g.find(m => m.me);
  async function setGate(key: GateKey, action: 'grant' | 'decline' | 'revoke') {
    if (!own || !me || gates.isError || gateLock.current) return;
    const to = nextGate(me[key], action); if (!to) return;
    gateLock.current = true; setSavingGate(true);
    try {
      await updateOwnConsent(uid, key, to);
      await qc.invalidateQueries({ queryKey: ['genesis', uid] });
      toast.success(`Souhlas: ${gateLabels[to]}.`);
    } catch { toast.error('Souhlas se nepodařilo změnit. Obnovte stav a zkuste to znovu.'); }
    finally { gateLock.current = false; setSavingGate(false); }
  }
  async function run() {
    stop.current = false; setBusy(true);
    try {
      let s = step;
      const canArchive = mode === 'joint' ? jointReady(g) : archiveReady(me); const canChat = mode === 'joint' ? jointReady(g) : chatReady(g);
      while (!stop.current && s < plan.length && canArchive) {
        const range = plan[s]; if (!range) break; const [from, to] = range; const r = await batch({ data: { source: 'archive', mode, from, to } });
        if (r.kind === 'blocked') { toast.error(r.reason); return; }
        setCands(c => dedupe([...c, ...r.candidates])); s++; setStep(s);
      }
      let c = cursor;
      while (!stop.current && c !== 'done' && canChat) {
        const r = await batch({ data: { source: 'chat', mode, cursor: c } });
        if (r.kind === 'blocked') { toast.error(r.reason); return; }
        setCands(x => dedupe([...x, ...r.candidates])); c = r.next; setCursor(c);
      }
      if (stop.current) toast('Zastaveno. Můžete pokračovat.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Dávka selhala.'); } finally { setBusy(false); }
  }
  async function save() {
    const chosen = cands.filter((_, i) => pick.has(i)).map(c => ({ type: c.type, statement: c.statement, confidence: c.confidence, conflict_key: c.conflict_key, safety: c.safety, refs: c.refs.map(r => ({ kind: r.kind, id: r.id })) }));
    if (!chosen.length) return;
    const { error } = await supabase.rpc('genesis_save_foundation_insights' as never, { source_uuid: crypto.randomUUID(), insights: chosen } as never);
    if (error) toast.error(error.message); else { toast.success('Vybrané poznatky uloženy soukromě.'); setCands(cands.filter((_, i) => !pick.has(i))); setPick(new Set()); }
  }
  async function publish() {
    const chosen = cands.filter((_, i) => pick.has(i)).map(c => ({ type: c.type, statement: c.statement, confidence: c.confidence, conflict_key: c.conflict_key, safety: c.safety, refs: c.refs.map(r => ({ kind: r.kind, id: r.id })) }));
    if (!chosen.length) return;
    const summary = `Společný report: ${chosen.length} vybraných poznatků (AI návrhy, neověřeno).`;
    const { error } = await supabase.rpc('genesis_publish_foundation_report' as never, { summary, insights: chosen } as never);
    if (error) toast.error(error.message); else { toast.success('Report zpřístupněn oběma členům.'); void qc.invalidateQueries({ queryKey: ['genesis', uid, 'foundation-reports'] }); }
  }
  if (!own) return null;
  if (gates.isError || !gates.data) return <section className='content-section'><h2>Historický archiv Bára × Lukáš</h2><p role='status'>{gates.isError ? gates.error.message === 'migration-pending' ? 'Čeká na databázovou aktualizaci. Souhlasy zatím nelze měnit; nic se nezpracovává.' : 'Stav souhlasů se nepodařilo načíst. Nic se nezpracovává.' : 'Načítání souhlasů…'}</p>{Object.values(GATES).map(gate => <div className='import-item' key={gate.title}><strong>{gate.title}</strong><p>{gate.text}</p></div>)}<Button variant='outline' disabled={gates.isFetching} onClick={() => void gates.refetch()}>Obnovit stav</Button></section>;
  return <section className='content-section'>
    <h2>Historický archiv Bára × Lukáš</h2>
    <p className='notice'><ShieldCheck />{VISUAL_NOTICE}</p>
    {(Object.keys(GATES) as GateKey[]).map(k => <div key={k} className='import-item'>
      <strong>{GATES[k].title}</strong><p className='text-sm'>{GATES[k].text}</p>
      <ul className='text-sm'>{g.map((m, i) => <li key={i}>{m.me ? 'Vy' : m.name || 'Druhý člen'}: <strong>{gateLabels[m[k]]}</strong></li>)}</ul>
      <div className='flex flex-wrap gap-2 mt-2' role='group' aria-label={GATES[k].title}>
        {me && me[k] !== 'granted' && <Button disabled={savingGate} size='sm' onClick={() => void setGate(k, 'grant')}>Souhlasím</Button>}
        {me && me[k] !== 'granted' && me[k] !== 'declined' && <Button disabled={savingGate} size='sm' variant='outline' onClick={() => void setGate(k, 'decline')}>Odmítám</Button>}
        {me && me[k] === 'granted' && <Button disabled={savingGate} size='sm' variant='outline' onClick={() => void setGate(k, 'revoke')}>Odvolat</Button>}
      </div></div>)}
    <p className='small-label mt-2'>Soukromý archivní prostor: {archiveReady(me) ? 'povolen' : 'nepovolen'} · Společný chat: {chatReady(g) ? 'povolen (oba)' : 'nepovolen'} · Společná analýza: {jointReady(g) ? 'povolena oběma' : 'čeká na oba souhlasy'}</p>
    {!consentOnly && <>
    <p className='text-sm mt-2'>Odhad: až {estimateCalls(ARCHIVE_PAGES, 0)} AI volání pro archiv (dávky po 5 stranách) + 1 volání na každých 150 sdílených zpráv. Spouští se jen tlačítkem; lze zastavit a pokračovat.</p>
    <div className='flex gap-2 mt-2' role='radiogroup' aria-label='Režim'>
      <Button size='sm' variant={mode === 'private' ? 'default' : 'outline'} disabled={busy} onClick={() => setMode('private')}>Soukromý archivní prostor</Button>
      <Button size='sm' variant={mode === 'joint' ? 'default' : 'outline'} disabled={busy || !jointReady(g)} onClick={() => setMode('joint')}>Společná analýza</Button>
    </div>
    <p className='text-sm'>{mode === 'joint' ? 'Společný režim: oba členové udělili všechny souhlasy; vybrané poznatky lze zpřístupnit oběma jako report (bez textu archivu).' : 'Soukromý režim: výsledky vidíte jen vy. Druhému členovi se nic nezobrazí.'}</p>
    <div className='flex gap-2 mt-2'>
      <Button disabled={busy || (mode === 'joint' ? !jointReady(g) : !archiveReady(me) && !chatReady(g))} onClick={() => void run()}><Play />{step || cursor ? 'Pokračovat' : 'Spustit analýzu'}</Button>
      {busy && <Button variant='outline' onClick={() => { stop.current = true; }}><Pause />Zastavit</Button>}
    </div>
    <p className='small-label'>Archiv: dávka {step}/{plan.length} · Chat: {cursor === 'done' ? 'hotovo' : cursor ? 'probíhá' : 'nezahájen'}</p>
    <div className='import-item mt-2'><Archive /> <span className='text-sm'>Pracovní výtah „kompletni_vytah_pripad_Bara_Lukas.pdf“ zatím není v Genesis. Lze jej připojit až po nahrání přes Import archivu, s kontrolou otisku proti duplicitám, jen do vašeho soukromého archivu. Jde o sekundární syntézu; při rozporu platí screenshoty.</span></div>
    {cands.length > 0 && <div className='mt-3'>
      <p className='notice'>AI návrhy, nic není uloženo. Vyberte jednotlivé poznatky k soukromému uložení.</p>
      {cands.map((c, i) => <label key={i} className='checkbox-line import-item'>
        <input type='checkbox' checked={pick.has(i)} onChange={e => { const n = new Set(pick); if (e.target.checked) n.add(i); else n.delete(i); setPick(n); }} />
        <span><strong>{labels[c.type]}</strong> · jistota {c.confidence}{c.ocr_uncertain ? ' · OCR neověřeno, originál vizuálně nepřečten' : ''}{c.safety ? ' · bezpečnostní signál' : ''}{c.conflict_key ? ` · rozpor „${c.conflict_key}“` : ''} · perspektiva {c.perspective}<br />{c.statement}<br />
          <small>Zdroje: {c.refs.map(r => r.kind === 'message' ? 'zpráva' : r.kind === 'ocr_page' ? `OCR s. ${r.page}` : `souhrn s. ${r.page}`).join(', ')}</small></span></label>)}
      <Button className='mt-2' disabled={!pick.size} onClick={() => void save()}><Save />Uložit vybrané soukromě</Button>
      {mode === 'joint' && jointReady(g) && <Button className='mt-2 ml-2' variant='outline' disabled={!pick.size} onClick={() => void publish()}>Zpřístupnit oběma jako report</Button>}
    </div>}
    <SharedReports uid={uid} visible={jointReady(g)} />
    </>}
  </section>;
}

type Report = { id: string; created_by: string | null; summary: string; insights: { type: string; statement: string; confidence: string; safety: boolean; conflict_key: string; refs: { kind: string; page?: number; author?: string; at?: string }[] }[]; disclaimer: string; created_at: string };
type Comment = { id: string; report_id: string; author_id: string; body: string; created_at: string };
/** Pair-visible reports; hidden (paused) for both while any gate is missing. Comments are append-only per author. */
function SharedReports({ uid, visible }: { uid: string; visible: boolean }) {
  const qc = useQueryClient(); const [text, setText] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: ['genesis', uid, 'foundation-reports'], enabled: visible, queryFn: async () => {
    const r = await supabase.from('shared_foundation_reports' as never).select('*').order('created_at', { ascending: false }).limit(20);
    const c = await supabase.from('shared_foundation_comments' as never).select('*').order('created_at').limit(500);
    if (r.error || c.error) throw new Error('unavailable');
    return { reports: (r.data ?? []) as unknown as Report[], comments: (c.data ?? []) as unknown as Comment[] };
  } });
  if (!visible) return <p className='small-label mt-3'>Společné reporty jsou pozastavené a skryté oběma, dokud oba nemají udělené všechny souhlasy. Nic se nemaže.</p>;
  if (!q.data?.reports.length) return null;
  async function comment(reportId: string) {
    const body = (text[reportId] ?? '').trim(); if (!body) return;
    const { error } = await supabase.from('shared_foundation_comments' as never).insert({ report_id: reportId, author_id: uid, body } as never);
    if (error) toast.error(error.message); else { setText({ ...text, [reportId]: '' }); void qc.invalidateQueries({ queryKey: ['genesis', uid, 'foundation-reports'] }); }
  }
  return <div className='mt-4'><h3>Společné reporty</h3>{q.data.reports.map(r => <details key={r.id} className='import-item'>
    <summary>{new Date(r.created_at).toLocaleString('cs-CZ')} · {r.created_by === uid ? 'zveřejnili jste vy' : 'zveřejnil druhý člen'}</summary>
    <p className='notice'>{r.disclaimer}</p><p className='text-sm'>{r.summary}</p>
    <ul className='text-sm'>{r.insights.map((i, n) => <li key={n}><strong>{labels[i.type] ?? i.type}</strong> · jistota {i.confidence}{i.safety ? ' · bezpečnostní signál' : ''}{i.conflict_key ? ` · rozpor „${i.conflict_key}“` : ''}: {i.statement} <small>({i.refs.map(x => x.kind === 'message' ? `zpráva ${x.author ?? ''}` : `${x.kind === 'ocr_page' ? 'OCR' : 'souhrn'} s. ${x.page}, vizuálně neověřeno`).join('; ')})</small></li>)}</ul>
    <h4 className='small-label mt-2'>Perspektivy členů (každý jen vlastní, nic nepřepisuje)</h4>
    {q.data.comments.filter(c => c.report_id === r.id).map(c => <p key={c.id} className='text-sm'><strong>{c.author_id === uid ? 'Vy' : 'Druhý člen'}:</strong> {c.body}{c.author_id === uid && <Button size='sm' variant='ghost' onClick={() => void supabase.from('shared_foundation_comments' as never).delete().eq('id', c.id).then(() => qc.invalidateQueries({ queryKey: ['genesis', uid, 'foundation-reports'] }))}>Smazat</Button>}</p>)}
    <textarea className='w-full mt-2' rows={2} maxLength={4000} value={text[r.id] ?? ''} onChange={e => setText({ ...text, [r.id]: e.target.value })} placeholder='Vaše vlastní perspektiva' aria-label='Vaše vlastní perspektiva' />
    <Button size='sm' onClick={() => void comment(r.id)}>Přidat perspektivu</Button>
  </details>)}</div>;
}