import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Brain, HeartHandshake, LifeBuoy, LockKeyhole, ScanSearch, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useGenesis } from './provider';
import { CloneLearningPanel } from './clone-learning';
import { takeAssistantDraft } from '@/lib/genesis/assistant-draft';
import { FoundationPanel } from './foundation';
import { Shell, PageTitle, Loading } from './shell';
import { runIntelligence } from '@/lib/genesis/intelligence.functions';
import { AI_DISCLAIMER, moduleLabels, type IntelligenceModule, type IntelligenceOutput, type IntelligenceResult, type Evidence } from '@/lib/genesis/intelligence';
import { claimLabels, pageRef } from '@/lib/genesis/memory';

function useIntel(uid?: string) {
  return useQuery({ queryKey: ['genesis', uid, 'intelligence'], enabled: Boolean(uid), queryFn: async () => {
    const [r, c, h] = await Promise.all([
      supabase.from('memory_records').select('id,body,claim_type,occurred_on,page_from,page_to,review_status').eq('owner_id', uid!).order('occurred_on'),
      supabase.from('ai_clones').select('*').eq('owner_id', uid!).order('created_at'),
      supabase.from('intelligence_runs').select('*').eq('owner_id', uid!).order('created_at', { ascending: false }).limit(50),
    ]);
    for (const x of [r, c, h]) if (x.error) throw new Error(x.error.message);
    return { records: r.data ?? [], clones: c.data ?? [], runs: h.data ?? [] };
  } });
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <div className='mt-3'><h3 className='small-label'>{title}</h3><ul className='list-disc pl-5 text-sm'>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>;
}
export function OutputView({ o, evidence, otherAvailable }: { o: IntelligenceOutput; evidence: Evidence[]; otherAvailable: boolean }) {
  return <div>
    <p className='notice'><ShieldCheck />{AI_DISCLAIMER}</p>
    {o.clone_reply && <div className='mt-3'><h3 className='small-label'>Simulovaná odpověď (ne skutečný člověk)</h3><p className='text-sm italic'>{o.clone_reply}</p></div>}
    <List title='Pozorovatelné skutečnosti' items={o.observable_facts} />
    {o.owner_perspective && <div className='mt-3'><h3 className='small-label'>Perspektiva autora záznamů</h3><p className='text-sm'>{o.owner_perspective}</p></div>}
    <div className='mt-3'><h3 className='small-label'>Perspektiva druhé osoby</h3><p className='text-sm'>{otherAvailable && o.other_perspective ? o.other_perspective : 'V datech není dostupná — Genesis ji nedomýšlí.'}</p></div>
    <List title='Citované emoce' items={o.quoted_emotions} />
    <List title='Možné interpretace (domněnky)' items={o.interpretations} />
    <List title='Alternativní vysvětlení' items={o.alternatives} />
    <List title='Neznámé' items={o.unknowns} />
    <List title='Předpoklady' items={o.assumptions} />
    <List title='Nejistota' items={o.uncertainty} />
    <List title='Deeskalační formulace' items={o.deescalation} />
    <List title='Možné hranice' items={o.boundaries} />
    {o.safety_signals.length > 0 && <div className='notice danger mt-3'><LifeBuoy /><div><strong>Bezpečnostní signál</strong><ul className='list-disc pl-5 text-sm'>{o.safety_signals.map((s, i) => <li key={i}>{s}</li>)}</ul><p className='text-sm'>Pokud jde o aktuální situaci, volejte 112 nebo Linku první psychické pomoci 116 123.</p></div></div>}
    <div className='mt-3'><h3 className='small-label'>Zdroje (ID záznamů a strany)</h3>{evidence.length ? <ul className='text-xs'>{evidence.map(e => <li key={e.record_id}><code>{e.record_id.slice(0, 8)}</code> · {claimLabels[e.claim_type] ?? e.claim_type} · {e.pages}{o.cited_record_ids.includes(e.record_id) ? ' · citováno AI' : ''}</li>)}</ul> : <p className='text-xs'>Bez záznamů z paměti.</p>}</div>
  </div>;
}

function SafetyPanel() {
  return <div role='alert' className='notice danger'><LifeBuoy /><div><h2>Vaše bezpečí má přednost</h2><p>V textu je výrok o sebevraždě nebo nebytí. Genesis teď nebude dělat partnerskou analýzu. Pokud jste v ohrožení, volejte hned:</p>
    <ul className='text-sm'><li><strong>112</strong> – tísňové volání</li><li><strong>155</strong> – záchranná služba</li><li><strong>116 123</strong> – Linka první psychické pomoci (nonstop)</li><li><strong>116 111</strong> – Linka bezpečí (do 26 let)</li></ul>
    <p className='text-sm'>Pokud jste v bezpečí, zkuste být teď s někým, komu důvěřujete.</p></div></div>;
}

export function IntelligenceView() {
  const g = useGenesis(); const qc = useQueryClient(); const uid = g.user?.id ?? '';
  const q = useIntel(uid || undefined); const run = useServerFn(runIntelligence);
  const [draft] = useState(() => takeAssistantDraft());
  const [tab, setTab] = useState<IntelligenceModule>(draft ? 'emotional' : 'mirror');
  const [sel, setSel] = useState<string[]>([]); const [text, setText] = useState(draft);
  const [cloneId, setCloneId] = useState(''); const [cloneName, setCloneName] = useState(''); const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<IntelligenceResult | null>(null);
  const accepted = Boolean(g.data?.consent?.accepted); const ai = Boolean(g.data?.consent?.ai); const allowed = accepted && ai;
  const refresh = () => qc.invalidateQueries({ queryKey: ['genesis', uid, 'intelligence'] });

  async function start() {
    setBusy(true); setRes(null);
    try { setRes(await run({ data: { module: tab, recordIds: tab === 'mirror' ? sel : [], text: tab === 'mirror' ? '' : text, cloneId: tab === 'clone' ? cloneId || null : null } })); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Analýza selhala.'); } finally { setBusy(false); }
  }
  async function save() {
    if (res?.kind !== 'analysis') return;
    const { error } = await supabase.from('intelligence_runs').insert({ owner_id: uid, module: res.module, record_ids: res.record_ids, clone_id: res.module === 'clone' ? cloneId || null : null, model: res.model, output: { output: res.output, evidence: res.evidence, other_perspective_available: res.other_perspective_available } as unknown as Json });
    if (error) toast.error(error.message); else { toast.success('Uloženo soukromě.'); void refresh(); }
  }
  async function db(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) { const { error } = await fn(); if (error) toast.error(error.message); else { toast.success(ok); void refresh(); } }

  if (q.isLoading) return <Shell><Loading /></Shell>;
  const d = q.data ?? { records: [], clones: [], runs: [] };
  return <Shell>
    <PageTitle eyebrow='GENESIS INTELLIGENCE' title='Intelligence Core' description='Reflexe na vyžádání. Výstupy jsou návrhy AI, nikoli fakta, a ukládají se jen soukromě, když o to požádáte.' />
    <div className='notice'><LockKeyhole /><div><h2>Soukromí a souhlasy</h2>
      <p>Základní souhlas: <strong>{accepted ? 'aktivní' : 'chybí'}</strong> · Souhlas s AI: <strong>{ai ? 'aktivní' : 'vypnutý'}</strong></p>
      <p className='text-sm'>AI běží jen po stisku tlačítka. Pracuje pouze s vašimi vlastními záznamy, nikdy se soukromou pamětí partnera. E-maily a telefonní čísla se před odesláním odstraní. Žádné diagnózy, skóre, určování viny ani zprávy za partnera. Auditní deník ukládá jen typ akce.</p>
      {!allowed && <Button asChild className='mt-2' variant='outline'><Link to='/settings'>Upravit souhlasy</Link></Button>}</div></div>

    <div className='flex gap-2 flex-wrap my-4' role='tablist'>{(['mirror', 'emotional', 'clone'] as const).map(m => <Button key={m} role='tab' aria-selected={tab === m} variant={tab === m ? 'default' : 'outline'} onClick={() => { setTab(m); setRes(null); }}>{m === 'mirror' ? <ScanSearch /> : m === 'emotional' ? <HeartHandshake /> : <UserRound />}{moduleLabels[m]}</Button>)}</div>

    <section className='content-section'>
      {tab === 'mirror' && <><h2>Mirror Logic</h2><p className='text-sm text-muted-foreground'>Vyberte vlastní záznamy. Výstup odděluje skutečnosti, perspektivy, interpretace, alternativy a nejistotu.</p>
        {d.records.length ? <div className='max-h-72 overflow-auto mt-2'>{d.records.map(r => <label key={r.id} className='checkbox-line'><input type='checkbox' checked={sel.includes(r.id)} onChange={e => setSel(e.target.checked ? [...sel, r.id] : sel.filter(x => x !== r.id))} /><span className='text-sm'>{r.occurred_on ?? '?'} · {claimLabels[r.claim_type]} · {pageRef(r)} — {r.body.slice(0, 120)}</span></label>)}</div> : <p className='text-sm'>Zatím nemáte záznamy. <Link to='/memory' className='underline'>Genesis Memory</Link></p>}</>}
      {tab === 'emotional' && <><h2>Emotional Processor</h2><p className='text-sm text-muted-foreground'>Vložte text, který sami chcete reflektovat. Nepište sem cizí neveřejné zprávy bez svolení.</p><Textarea className='mt-2' rows={6} maxLength={6000} value={text} onChange={e => setText(e.target.value)} /></>}
      {tab === 'clone' && <><h2>AI klon — simulace vaší perspektivy</h2>
        <p className='text-sm text-muted-foreground'>Klon je jasně označená simulace založená jen na vašich vlastních záznamech. Není to skutečný člověk, nevyjadřuje souhlas a nemůže nic odeslat partnerovi.</p>
        {d.clones.map(c => <div key={c.id} className='import-item flex items-center justify-between gap-2'><label className='checkbox-line'><input type='radio' name='clone' checked={cloneId === c.id} disabled={!c.enabled} onChange={() => setCloneId(c.id)} /><span>{c.label} {c.enabled ? '' : '(vypnuto)'}</span></label>
          <div className='flex gap-1'><Button size='sm' variant='outline' onClick={() => void db(() => supabase.from('ai_clones').update({ enabled: !c.enabled }).eq('id', c.id), c.enabled ? 'Klon vypnut.' : 'Klon zapnut.')}>{c.enabled ? 'Vypnout' : 'Zapnout'}</Button><Button size='sm' variant='ghost' aria-label='Smazat klon' onClick={() => { if (confirm('Smazat klon?')) void db(() => supabase.from('ai_clones').delete().eq('id', c.id), 'Klon smazán.'); }}><Trash2 /></Button></div></div>)}
        {d.clones.length === 0 && <div className='mt-2'><Input placeholder='Název klonu, např. Moje perspektiva' maxLength={80} value={cloneName} onChange={e => setCloneName(e.target.value)} />
          <label className='checkbox-line mt-2'><input type='checkbox' checked={ack} onChange={e => setAck(e.target.checked)} /><span>Rozumím, že jde o simulaci mé vlastní perspektivy, ne o skutečného člověka ani o souhlas kohokoli.</span></label>
          <Button className='mt-2' disabled={!allowed || !ack || !cloneName.trim()} onClick={() => void db(() => supabase.from('ai_clones').insert({ owner_id: uid, label: cloneName.trim(), simulation_acknowledged: true }), 'Klon vytvořen.')}>Vytvořit klon</Button></div>}
        <Textarea className='mt-3' rows={3} maxLength={2000} placeholder='Na co se chcete klonu zeptat?' value={text} onChange={e => setText(e.target.value)} /></>}
      <Button className='mt-3' disabled={!allowed || busy} onClick={() => void start()}><Brain />{busy ? 'Probíhá…' : 'Spustit na vyžádání'}</Button>
    </section>

    {res?.kind === 'safety' && <SafetyPanel />}
    {res?.kind === 'analysis' && <section className='content-section'><div className='section-heading'><h2>Výstup: {moduleLabels[res.module]}</h2><Button size='sm' onClick={() => void save()}><Save />Uložit soukromě</Button></div>
      {res.redactions > 0 && <p className='small-label'>Před odesláním odstraněno kontaktních údajů: {res.redactions}</p>}
      <OutputView o={res.output} evidence={res.evidence} otherAvailable={res.other_perspective_available} /></section>}

    {allowed && <CloneLearningPanel uid={uid} ownLearning={Boolean((g.data?.consent as { clone_learning?: boolean } | null | undefined)?.clone_learning)} />}
    {allowed && <FoundationPanel uid={uid} />}

    <section className='content-section'><h2>Historie uložených analýz</h2>
      {d.runs.length ? d.runs.map(r => { const p = r.output as unknown as { output: IntelligenceOutput; evidence: Evidence[]; other_perspective_available: boolean }; return <details key={r.id} className='import-item'><summary>{new Date(r.created_at).toLocaleString('cs-CZ')} · {moduleLabels[r.module as IntelligenceModule]} · záznamů: {r.record_ids.length}</summary>
        <OutputView o={p.output} evidence={p.evidence} otherAvailable={p.other_perspective_available} />
        <Button size='sm' variant='ghost' onClick={() => void db(() => supabase.from('intelligence_runs').delete().eq('id', r.id), 'Analýza smazána.')}><Trash2 />Smazat</Button></details>; }) : <p className='text-sm text-muted-foreground'>Zatím nic uloženo.</p>}
    </section>
  </Shell>;
}