import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { Heart, Pause, Play, Gift, Check, Plus, RotateCcw, ShieldCheck, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useGenesis } from './provider';
import { Shell, PageTitle, Loading } from './shell';
import { getHeartData, heartAction } from '@/lib/genesis/heart.functions';
import { activityLabels, rewardLabels, reasonLabels, statusLabels, ledgerLabels, heartBalance, nextMonday, canRedeem, type HeartAction } from '@/lib/genesis/heart';

type HeartData = Awaited<ReturnType<typeof getHeartData>>;
type Activity = keyof typeof activityLabels;
type RewardKind = keyof typeof rewardLabels;
type Reason = keyof typeof reasonLabels;
type ActionWithoutKey = HeartAction extends infer A ? A extends { requestId: string } ? Omit<A, 'requestId'> : never : never;
const fmt = (date: string) => new Date(date.includes('T') ? date : `${date}T12:00:00Z`).toLocaleDateString('cs-CZ');

export function HeartWeekView() {
  const g = useGenesis(); const qc = useQueryClient();
  const fetchData = useServerFn(getHeartData); const action = useServerFn(heartAction);
  const [busy, setBusy] = useState(false); const inFlight = useRef(false);
  const retryKeys = useRef(new Map<string, string>());
  const q = useQuery({ queryKey: ['genesis', g.user?.id, 'heart'], enabled: Boolean(g.user), queryFn: () => fetchData() });
  async function execute(value: ActionWithoutKey) {
    if (inFlight.current) return false;
    const signature = JSON.stringify(value);
    let requestId = retryKeys.current.get(signature);
    if (!requestId) { requestId = crypto.randomUUID(); retryKeys.current.set(signature, requestId); }
    inFlight.current = true; setBusy(true);
    try {
      await action({ data: { ...value, requestId } });
      retryKeys.current.delete(signature);
      await qc.invalidateQueries({ queryKey: ['genesis'] });
      toast.success('Vaše rozhodnutí bylo zaznamenáno.'); return true;
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Akce se nezdařila.'); return false; }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (q.error) return <Shell><div role='alert' className='notice danger'>Heart Week nelze načíst.<Button variant='outline' onClick={() => void q.refetch()}>Zkusit znovu</Button></div></Shell>;
  if (g.loading || q.isPending) return <Shell><Loading /></Shell>;
  if (!g.user || !q.data) return null;
  return <Shell><HeartWorkspace data={q.data} userId={g.user.id} pair={g.pair} members={g.data?.members ?? []} consented={Boolean(g.data?.consent?.accepted)} busy={busy} execute={execute} /></Shell>;
}

function HeartWorkspace({ data: d, userId, pair, members, consented, busy, execute }: { data: HeartData; userId: string; pair: string | null; members: { user_id: string; display_name: string }[]; consented: boolean; busy: boolean; execute: (x: ActionWithoutKey) => Promise<boolean> }) {
  const upcoming = nextMonday(new Date()); const today = new Date().toISOString().slice(0,10);
  const [weekStart, setWeekStart] = useState(upcoming);
  const [selectedWeek, setSelectedWeek] = useState('');
  const [activity, setActivity] = useState<Activity>('reflection'); const [due, setDue] = useState(upcoming);
  const [target, setTarget] = useState(5); const [points, setPoints] = useState(1); const [bonus, setBonus] = useState(3); const [effective, setEffective] = useState(upcoming);
  const [allowed, setAllowed] = useState<Activity[]>(['reflection','walk','household','rest','care']);
  const [kind, setKind] = useState<RewardKind>('tea'); const [tier, setTier] = useState(1); const [cost, setCost] = useState(5); const [perfectRequired, setPerfectRequired] = useState(0); const [previous, setPrevious] = useState('');
  const [editing, setEditing] = useState<string | null>(null); const [reason, setReason] = useState<Reason>('none'); const [explanation, setExplanation] = useState(''); const [outcome, setOutcome] = useState<'completed'|'missed'|'postponed'|'exempt'>('completed');
  const balance = heartBalance(d.ledger); const perfectCount = d.weeks.filter(w => w.perfect).length;
  const latest = new Map(d.outcomes.map(o => o.agreement_id).map(id => [id, d.outcomes.find(o => o.agreement_id === id)]));
  const blackDots = [...latest.values()].filter(o => o?.status === 'missed' || o?.status === 'postponed').length;
  const selfPaused = d.controls.find(c => c.owner_id === userId)?.paused ?? false;
  const isPaused = members.some(m => d.controls.find(c => c.owner_id === m.user_id)?.paused);
  const enabled = Boolean(pair && members.length === 2 && consented && !isPaused);
  const wk = d.weeks.find(w => w.id === selectedWeek) ?? d.weeks[0];
  const wkRule = d.rules.find(r => r.id === wk?.rule_id);
  const planActivity = (wkRule?.activities.includes(activity) ? activity : wkRule?.activities[0] ?? 'reflection') as Activity;
  const lastDay = wk ? new Date(new Date(`${wk.week_start}T00:00:00Z`).getTime()+6*86400000).toISOString().slice(0,10) : upcoming;
  const planDue = wk && (due < wk.week_start || due > lastDay) ? wk.week_start : due;
  const agreements = d.agreements.filter(a => a.week_id === wk?.id);
  async function submitRule(e: FormEvent) { e.preventDefault(); await execute({ operation:'propose', input: { effective_on: effective, target, points, bonus, activities: allowed } }); }
  async function submitReward(e: FormEvent) { e.preventDefault(); const ok = await execute({ operation:'reward', input: { kind, tier, cost, perfect_required: perfectRequired, ...(previous ? { previous_id: previous } : {}) } }); if (ok) setPrevious(''); }
  return <>
    <PageTitle eyebrow='ETAPA 3.0 · BALANCED / VAULT / INDIVIDUAL' title='Heart Week' description='Vlastní malé kroky. Dobrovolné dohody. Žádné skóre lidské hodnoty.' action={pair ? <Button variant='outline' disabled={busy} onClick={() => void execute({ operation:'pause', input:{ paused: !selfPaused } })}>{selfPaused ? <Play /> : <Pause />}{selfPaused ? 'Obnovit mou účast' : 'Pozastavit systém'}</Button> : undefined} />
    <div className='notice'><ShieldCheck /><div><h2>Oba mají stejné hranice</h2><p>Každý může pozastavit systém. Nemoc, práce, péče o děti a nouze nemají trest ani puntík. Srdíčka se nepřevádějí; výsledky a vysvětlení zůstávají soukromé.</p></div></div>
    {isPaused && <div role='status' className='notice'><Pause /><div><h2>Heart Week je pozastavený</h2><p>{members.filter(m => d.controls.find(c => c.owner_id === m.user_id)?.paused).map(m => m.user_id === userId ? 'Vy' : m.display_name).join(', ')}. Každý obnovuje jen vlastní účast. Pauza nemaže historii ani neodebírá srdíčka.</p></div></div>}
    {(!pair || members.length !== 2) && <div className='notice'><p>Společná kritéria potřebují dva samostatné účty. Osobní katalog odměn můžete připravit už nyní.</p><Button asChild variant='outline'><Link to='/workspace'>Náš pár</Link></Button></div>}
    {!consented && <div className='notice danger'><p>Nové záznamy vyžadují vlastní souhlas.</p><Button asChild variant='outline'><Link to='/onboarding'>Vlastní souhlas</Link></Button></div>}
    <section className='content-section'><div className='grid grid-cols-2 md:grid-cols-4 gap-6'>
      <div><span className='small-label'>MOJE SRDÍČKA</span><div className='flex items-center gap-2 text-3xl font-semibold text-primary'><Heart aria-hidden='true' />{balance}</div></div>
      <div><span className='small-label'>PERFECT WEEK</span><p className='text-3xl font-semibold'>{perfectCount}</p></div>
      <div><span className='small-label'>OTEVŘENÉ PUNTÍKY</span><p className='text-3xl font-semibold'>{blackDots}</p></div>
      <div><span className='small-label'>DLOUHODOBĚ ZÍSKÁNO</span><p className='text-3xl font-semibold'>{d.ledger.filter(l => l.delta > 0 && l.category !== 'refund').reduce((s,l) => s+l.delta,0)}</p></div>
    </div></section>
    <Tabs defaultValue='week'>
      <TabsList className='h-auto flex flex-wrap justify-start gap-1'><TabsTrigger value='week'><CalendarDays /> Můj týden</TabsTrigger><TabsTrigger value='vault'><Gift /> Reward Vault</TabsTrigger><TabsTrigger value='rules'><ShieldCheck /> Společná pravidla</TabsTrigger><TabsTrigger value='history'><Heart /> Historie</TabsTrigger></TabsList>
      <TabsContent value='week'>
        <section className='content-section'><h2>Budoucí týden</h2>
          <form className='flex flex-wrap items-end gap-3' onSubmit={e => { e.preventDefault(); void execute({ operation:'week', input:{ week_start: weekStart } }); }}><label className='field'><span>Pondělí · kalendář UTC</span><Input aria-label='Začátek týdne' type='date' min={upcoming} value={weekStart} onChange={e => { setWeekStart(e.target.value); setDue(e.target.value); }} required /></label><Button type='submit' disabled={busy || !enabled}><Plus />Připravit můj týden</Button></form>
          <p className='text-sm text-muted-foreground mt-3'>Týden používá neměnnou verzi kritérií schválenou oběma. Dohody vznikají jen před pondělím; pozdější pravidla již naplánovaný týden nemění.</p>
        </section>
        {wk ? <section className='content-section'><div className='section-heading'><h2>Týden od {fmt(wk.week_start)}</h2><label className='field'><span>Vybraný týden</span><select className='border rounded-md bg-background h-10 px-2' value={wk.id} onChange={e => setSelectedWeek(e.target.value)}>{d.weeks.map(w => <option key={w.id} value={w.id}>{fmt(w.week_start)}</option>)}</select></label></div>
          <p className='small-label'>Verze pravidel {wk.rule_id.slice(0,8)} · {wkRule?.target} naplánovaných dohod · {wkRule?.points} srdíček za splnění · bonus {wkRule?.bonus}</p>
          {wk.week_start > today && <form className='form-stack mt-4' onSubmit={e => { e.preventDefault(); void execute({ operation:'plan', input:{ week_id:wk.id, activity:planActivity, due_on:planDue } }); }}>
            <div className='grid sm:grid-cols-2 gap-4'><label className='field'><span>Moje dobrovolná dohoda</span><select className='border rounded-md bg-background h-10 px-2' value={planActivity} onChange={e => setActivity(e.target.value as Activity)}>{(wkRule?.activities ?? []).map(a => <option key={a} value={a}>{activityLabels[a as Activity]}</option>)}</select></label><label className='field'><span>Datum v tomto týdnu</span><Input type='date' aria-label='Datum dohody' min={wk.week_start} max={lastDay} value={planDue} onChange={e => setDue(e.target.value)} required /></label></div>
            <Button type='submit' disabled={busy || !enabled}><Plus />Přidat mou dohodu</Button>
          </form>}
          {!agreements.length && <p className='text-muted-foreground mt-5'>Zatím žádné plánované dohody.</p>}
          {agreements.map(a => { const o = latest.get(a.id); const history = d.outcomes.filter(x => x.agreement_id === a.id); return <article key={a.id} className='import-item'>
            <div className='section-heading'><strong>{activityLabels[a.activity as Activity]}</strong><span className='small-label'>{fmt(a.due_on)}</span></div>
            <p>{statusLabels[o?.status ?? 'planned']}</p>
            {o && <p className='text-sm text-muted-foreground'>{reasonLabels[o.reason as Reason]}{o.explanation ? ` · ${o.explanation}` : ''}</p>}
            {editing === a.id ? <form className='form-stack mt-3' onSubmit={e => { e.preventDefault(); void execute(wk.finalized_at ? { operation:'explain', input:{id:a.id,explanation} } : { operation:'outcome', input:{id:a.id,status:outcome,reason,explanation} }).then(ok => { if (ok) setEditing(null); }); }}>
              {!wk.finalized_at && <div className='grid sm:grid-cols-2 gap-4'><label className='field'><span>Výsledek dohody</span><select aria-label='Výsledek dohody' className='border rounded-md bg-background h-10 px-2' value={outcome} onChange={e => setOutcome(e.target.value as typeof outcome)}><option value='completed'>Splněno</option><option value='postponed'>Odloženo</option><option value='missed'>Nesplněno</option><option value='exempt'>Omluvená překážka</option></select></label><label className='field'><span>Důvod · objektivní překážka vždy bez puntíku</span><select aria-label='Důvod dohody' className='border rounded-md bg-background h-10 px-2' value={reason} onChange={e => setReason(e.target.value as Reason)}>{Object.entries(reasonLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label></div>}
              <label className='field'><span>Moje vysvětlení / doplnění</span><Textarea aria-label='Vysvětlení dohody' maxLength={2000} value={explanation} onChange={e => setExplanation(e.target.value)} /></label>
              <div className='flex flex-wrap gap-2'><Button type='submit' disabled={busy || !enabled}><Check />Zaznamenat novou verzi</Button><Button type='button' variant='ghost' onClick={() => setEditing(null)}>Zrušit</Button></div>
            </form> : <div className='flex flex-wrap gap-2 mt-3'><Button variant='outline' size='sm' disabled={busy || !enabled || today < wk.week_start} onClick={() => { setEditing(a.id); setExplanation(''); setReason('none'); setOutcome('completed'); }}>Vysvětlit / opravit</Button>{o?.status === 'completed' && !wk.finalized_at && <Button variant='ghost' size='sm' disabled={busy || !enabled} onClick={() => { if (window.confirm('Dobrovolně vrátit srdíčka za tuto dohodu? Historie zůstane zachovaná.')) void execute({operation:'undo',input:{id:a.id}}); }}><RotateCcw />Vrátit přírůstek</Button>}</div>}
            {history.length > 0 && <details className='mt-3 text-sm'><summary className='cursor-pointer'>Historie vysvětlení ({history.length})</summary><ul className='mt-2 space-y-2'>{history.map(h => <li key={h.id}>{new Date(h.created_at).toLocaleString('cs-CZ')} · {statusLabels[h.status]} · {reasonLabels[h.reason as Reason]}{h.explanation ? ` · ${h.explanation}` : ''}</li>)}</ul></details>}
          </article>; })}
          {wk.finalized_at ? <div className='notice'><Check /><p>{wk.perfect ? 'Perfect Week potvrzen' : 'Týden uzavřen bez bonusu'} · splněno {wk.completed} / {wk.planned}, výjimky {wk.exempt}. Žádná srdíčka se za nesplnění neodebírají.</p></div> : <Button className='mt-5' disabled={busy || !enabled || today < new Date(`${wk.week_start}T00:00:00Z`).toISOString().slice(0,10) || new Date() < new Date(new Date(`${wk.week_start}T00:00:00Z`).getTime()+7*86400000)} onClick={() => void execute({operation:'finalize',input:{id:wk.id}})}><Check />Vyhodnotit ukončený týden</Button>}
          <p className='text-sm text-muted-foreground mt-3'>Perfect Week: nejméně domluvený počet plánovaných dohod, splněné všechny neomluvené dohody, alespoň jedna splněná a žádná pauza během týdne. Výjimky nesnižují zůstatek.</p>
        </section> : <section className='content-section'><p className='text-muted-foreground'>Váš první týden čeká na oboustranná pravidla a vlastní plán.</p></section>}
      </TabsContent>
      <TabsContent value='vault'>
        <section className='content-section'><h2><Gift /> Moje odměny · tři úrovně</h2><p>Odměny jsou vlastní, dobrovolné a nezávislé na intimitě, sexu, poslušnosti nebo přístupu k penězům. Katalog nabízí jen bezpečné osobní aktivity; vlastní jsou úroveň a podmínky.</p>
          <form className='form-stack mt-4' onSubmit={e => void submitReward(e)}><div className='grid sm:grid-cols-2 lg:grid-cols-4 gap-4'>
            <label className='field'><span>Odměna</span><select aria-label='Osobní odměna' className='border rounded-md bg-background h-10 px-2' value={kind} onChange={e => setKind(e.target.value as RewardKind)}>{Object.entries(rewardLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className='field'><span>Úroveň</span><select aria-label='Úroveň odměny' className='border rounded-md bg-background h-10 px-2' value={tier} onChange={e => { const t=Number(e.target.value); setTier(t); setCost([5,15,30][t-1] ?? 5); setPerfectRequired([0,1,3][t-1] ?? 0); }}><option value={1}>1 · Malá radost</option><option value={2}>2 · Prostor pro sebe</option><option value={3}>3 · Výjimečný čas</option></select></label>
            <label className='field'><span>Cena · srdíčka</span><Input aria-label='Cena odměny' type='number' min={1} max={10000} value={cost} onChange={e => setCost(Number(e.target.value))} required /></label>
            <label className='field'><span>Potřebné Perfect Week</span><Input aria-label='Potřebné Perfect Week' type='number' min={0} max={52} value={perfectRequired} onChange={e => setPerfectRequired(Number(e.target.value))} required /></label>
          </div><div className='flex flex-wrap gap-2'><Button type='submit' disabled={busy || !consented}><Plus />{previous ? 'Uložit novou verzi odměny' : 'Přidat vlastní odměnu'}</Button>{previous && <Button type='button' variant='ghost' onClick={() => setPrevious('')}>Zrušit úpravu</Button>}</div></form>
          <div className='grid md:grid-cols-3 gap-4 mt-6'>{[1,2,3].map(t => <div key={t}><h3 className='font-semibold'>Úroveň {t}</h3>{d.rewards.filter(r => r.active && r.tier === t).map(r => { const used = d.redemptions.some(x => x.reward_id === r.id); const unlocked=canRedeem(balance,perfectCount,r); return <article key={r.id} className='import-item'>
            <Gift className='text-primary mb-2' /><h4 className='font-medium'>{rewardLabels[r.kind as RewardKind]}</h4><p>{r.cost} srdíček · {r.perfect_required} Perfect Week</p><p className='small-label'>{used ? 'Již čerpáno' : unlocked ? 'Odemčeno' : 'Zamčeno'}</p>
            <div className='flex flex-wrap gap-2 mt-3'><Button size='sm' disabled={busy || !enabled || !unlocked || used} onClick={() => { if (window.confirm(`Čerpat vlastní odměnu za ${r.cost} srdíček?`)) void execute({operation:'redeem',input:{id:r.id}}); }}><Gift />Čerpat</Button><Button variant='ghost' size='sm' disabled={busy || !consented} onClick={() => { setPrevious(r.id); setKind(r.kind as RewardKind); setTier(r.tier); setCost(r.cost); setPerfectRequired(r.perfect_required); }}>Upravit do budoucna</Button><Button variant='ghost' size='sm' disabled={busy || !consented} onClick={() => void execute({operation:'archive_reward',input:{id:r.id}})}>Archivovat</Button></div>
          </article>; })}{!d.rewards.some(r => r.active && r.tier===t) && <p className='text-muted-foreground mt-3 text-sm'>Zatím bez odměny.</p>}</div>)}</div>
        </section>
        <section className='content-section'><h2>Historie čerpání</h2>{d.redemptions.length ? d.redemptions.map(r => { const refunded = d.ledger.some(l => l.redemption_id===r.id && l.category==='refund'); return <article className='import-item' key={r.id}><div className='section-heading'><strong>{rewardLabels[r.kind as RewardKind]}</strong><span>{r.cost} srdíček · {fmt(r.created_at)}</span></div><p>{refunded ? 'Vráceno · srdíčka obnovena' : 'Čerpáno'}</p><Button variant='outline' size='sm' disabled={busy || !consented || refunded} onClick={() => void execute({operation:'refund',input:{id:r.id}})}><RotateCcw />Vrátit odměnu</Button></article>; }) : <p className='text-muted-foreground'>Zatím bez čerpání.</p>}</section>
      </TabsContent>
      <TabsContent value='rules'>
        <section className='content-section'><h2>Nová verze společných kritérií</h2><p>Balanced · odměny Vault · individuální získávání. Změny platí nejdříve od příštího pondělí UTC, po výslovném potvrzení obou účtů. Původní pravidla zůstávají zachovaná.</p>
          <form className='form-stack mt-4' onSubmit={e => void submitRule(e)}><div className='grid sm:grid-cols-2 lg:grid-cols-4 gap-4'>
            <label className='field'><span>Účinnost od pondělí</span><Input aria-label='Účinnost pravidel' type='date' min={upcoming} value={effective} onChange={e => setEffective(e.target.value)} required /></label>
            <label className='field'><span>Minimum plánovaných dohod</span><Input aria-label='Minimum plánovaných dohod' type='number' min={1} max={21} value={target} onChange={e => setTarget(Number(e.target.value))} required /></label>
            <label className='field'><span>Srdíčka za splnění</span><Input aria-label='Srdíčka za splnění' type='number' min={1} max={10} value={points} onChange={e => setPoints(Number(e.target.value))} required /></label>
            <label className='field'><span>Perfect Week bonus</span><Input aria-label='Perfect Week bonus' type='number' min={0} max={20} value={bonus} onChange={e => setBonus(Number(e.target.value))} required /></label>
          </div><fieldset><legend className='text-sm mb-2'>Dobrovolné typy dohod</legend><div className='flex flex-wrap gap-4'>{(Object.entries(activityLabels) as [Activity,string][]).map(([v,l]) => <label className='checkbox-line' key={v}><input type='checkbox' checked={allowed.includes(v)} onChange={e => setAllowed(e.target.checked ? [...allowed,v] : allowed.filter(a => a!==v))} /><span>{l}</span></label>)}</div></fieldset><Button type='submit' disabled={busy || !enabled || !allowed.length}><Plus />Navrhnout pravidla oběma účtům</Button></form>
        </section>
        <section className='content-section'><h2>Verze a potvrzení</h2>{d.rules.length ? d.rules.map(r => { const approvals = d.approvals.filter(a => a.rule_id===r.id); const mine=approvals.some(a => a.user_id===userId); return <article key={r.id} className='import-item'><div className='section-heading'><strong>Verze {r.id.slice(0,8)} · od {fmt(r.effective_on)}</strong><span>{approvals.length}/2 potvrzení</span></div><p>{r.target} plánovaných dohod · {r.points} srdíček za splnění · bonus {r.bonus}</p><p className='text-sm'>{r.activities.map(a => activityLabels[a as Activity]).join(' · ')}</p><ul className='text-sm mt-2'>{members.map(m => <li key={m.user_id}>{m.user_id===userId ? 'Vy' : m.display_name}: {approvals.some(a => a.user_id===m.user_id) ? 'potvrzeno' : 'čeká na vlastní rozhodnutí'}</li>)}</ul><div className='flex flex-wrap gap-2 mt-3'><Button variant='outline' size='sm' disabled={busy || !enabled || mine || r.effective_on<=today} onClick={() => void execute({operation:'approve',input:{id:r.id}})}><Check />{mine ? 'Vámi potvrzeno' : 'Potvrdit tuto verzi'}</Button><Button variant='ghost' size='sm' disabled={!enabled} onClick={() => { setTarget(r.target); setPoints(r.points); setBonus(r.bonus); setAllowed(r.activities as Activity[]); setEffective(upcoming); }}>Připravit budoucí změnu</Button></div></article>; }) : <p className='text-muted-foreground'>Žádná společná pravidla zatím nejsou potvrzená.</p>}</section>
      </TabsContent>
      <TabsContent value='history'>
        <section className='content-section'><h2>Týdenní a dlouhodobý přehled · pouze moje výsledky</h2>{d.weeks.map(w => <article className='import-item' key={w.id}><div className='section-heading'><strong>Od {fmt(w.week_start)}</strong><span>{w.finalized_at ? w.perfect ? 'Perfect Week' : 'Uzavřeno' : 'Plán / probíhá'}</span></div><p>Splněno {w.completed ?? '—'} · omluveno {w.exempt ?? '—'} · plán {w.planned ?? d.agreements.filter(a => a.week_id===w.id).length}</p><p className='small-label'>Neměnná verze {w.rule_id.slice(0,8)} · čistý přírůstek {d.ledger.filter(l => l.week_id===w.id).reduce((s,l) => s+l.delta,0)}</p></article>)}{!d.weeks.length && <p className='text-muted-foreground'>Zatím žádné týdny.</p>}</section>
        <section className='content-section'><h2>Každý přírůstek a úbytek</h2>{d.ledger.map(l => <article className='import-item' key={l.id}><div className='section-heading'><strong>{ledgerLabels[l.category]}</strong><span className='font-semibold'>{l.delta>0 ? '+' : ''}{l.delta} ♡</span></div><p className='small-label'>{new Date(l.created_at).toLocaleString('cs-CZ')} · {l.id.slice(0,8)}</p></article>)}{!d.ledger.length && <p className='text-muted-foreground'>Zůstatek začíná na nule. Žádné automatické převody nebo tresty.</p>}</section>
      </TabsContent>
    </Tabs>
  </>;
}