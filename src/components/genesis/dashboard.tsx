import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Activity, Archive, ArrowRight, BarChart3, BookHeart, Brain, Check, ChevronRight, Cloud, Frown, Heart, Infinity as InfinityIcon, LockKeyhole, Meh, MessageCircle, Mic, Settings, ShieldCheck, Smile, Sun, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useGenesis } from './provider';
import { Shell, Loading } from './shell';
import { DataInventory } from './inventory';
import { InfinityMark } from './infinity-mark';

const moods = [{ label: 'Náročně', icon: Frown }, { label: 'Nic moc', icon: Cloud }, { label: 'Tak napůl', icon: Meh }, { label: 'Dobře', icon: Smile }, { label: 'Skvěle', icon: Sun }];
const modules = [
  { to: '/chat', title: 'Chat', caption: 'Lukáš × Bára', icon: MessageCircle, tone: 'blue' },
  { to: '/intelligence', title: 'AI Klony', caption: 'L & B · simulace', icon: Brain, tone: 'violet' },
  { to: '/memory', title: 'Paměť & Učení', caption: 'Zdroje a vzorce', icon: BookHeart, tone: 'violet' },
  { to: '/heart-week', title: 'Heart Week', caption: 'Vztahový modul', icon: Heart, tone: 'blue' },
  { to: '/assistant', title: 'Genesis – Asistent', caption: 'Hlas a rychlé akce', icon: Mic, tone: 'blue' },
  { to: '/analytics', title: 'Analýzy & Vzorec', caption: 'Z vašich záznamů', icon: BarChart3, tone: 'violet' },
  { to: '/archive', title: 'Archiv', caption: 'Zprávy a vzpomínky', icon: Archive, tone: 'violet' },
  { to: '/settings', title: 'Nastavení & Soukromí', caption: 'Vaše hranice', icon: Settings, tone: 'blue' },
] as const;

export function Dashboard() {
  const g = useGenesis();
  const demo = !g.user;
  const [mood, setMood] = useState(3);
  const [busy, setBusy] = useState(false);
  const own = g.data?.entries.filter(e => e.owner_id === g.user?.id) ?? [];
  const memories = g.data?.entries.filter(e => e.kind === 'memory') ?? [];
  const latest = own.find(e => e.kind === 'checkin');
  const name = g.data?.profile?.display_name;
  const partner = g.data?.members.find(m => m.user_id !== g.user?.id);
  async function quick() {
    if (!g.user) return;
    setBusy(true);
    await g.run(() => g.add({ kind: 'checkin', title: moods[mood]?.label ?? 'Dobře', body: 'Rychlý check-in', payload: { mood: mood + 1 }, shared: false, couple_id: g.pair }), 'Check-in zůstává soukromý.');
    setBusy(false);
  }
  return <Shell><div className='personal-home control-center'>
    <header className='cc-hero'>
      <div className='cc-title'><span className='cc-wordmark'>GENESIS <em>OS</em></span><span className='cc-sub'>Ovládací centrum</span></div>
      <div className='cc-orb' aria-hidden='true'><InfinityMark/></div>
      <h1 className='cc-greeting'>{name ? `Vítejte zpátky, ${name}.` : 'Vítejte ve svém prostoru.'}</h1>
    </header>
    {g.loading ? <Loading/> : <>
      {demo ? <div className='home-consent'><ShieldCheck size={16}/><span>Náhled · žádná osobní data.</span><Button asChild variant='link' size='sm'><Link to='/auth'>Přihlásit se<ArrowRight/></Link></Button></div> : !g.data?.consent?.accepted ? <div className='home-consent'><ShieldCheck size={16}/><span>Nejdříve vaše vlastní rozhodnutí.</span><Button asChild variant='link' size='sm'><Link to='/onboarding'>Můj souhlas<ArrowRight/></Link></Button></div> : null}
      <nav className='cc-grid' aria-label='Moduly Genesis'>{modules.map(({ to, title, caption, icon: Icon, tone }) => <Link key={to} to={to} className={`cc-tile tone-${tone}`}><Icon aria-hidden='true'/><strong>{title}</strong><small>{caption}</small></Link>)}</nav>
      <section className='cc-checkin' aria-labelledby='home-checkin-title'>
        <div className='cc-row'><h2 id='home-checkin-title'><Activity size={16}/> Jak se dnes cítíte?</h2><span className='cc-private'><LockKeyhole size={12}/> Jen pro vás</span></div>
        <div className='cc-moods' aria-label='Vaše nálada'>{moods.map(({ label, icon: Icon }, i) => <button type='button' key={label} className={`cc-mood ${mood === i ? 'is-selected' : ''}`} aria-pressed={mood === i} aria-label={label} title={label} onClick={() => setMood(i)}><Icon/><span>{label}</span></button>)}</div>
        {demo ? <Button asChild className='cc-primary'><Link to='/auth'>Můj první check-in<ArrowRight/></Link></Button> : <Button className='cc-primary' disabled={busy || !g.data?.consent?.accepted} onClick={() => void quick()}>{busy ? 'Ukládám…' : 'Zaznamenat'}{busy ? <Activity/> : <Check/>}</Button>}
        {latest && <p className='cc-last'>Poslední · <strong>{latest.title}</strong> · <time dateTime={latest.created_at}>{new Date(latest.created_at).toLocaleDateString('cs-CZ')}</time></p>}
      </section>
      <section className='cc-pair' aria-label='Náš prostor'>
        <Link to='/profiles' className='cc-person'><span className='person-avatar'>{name ? name.slice(0, 1) : <UserRound/>}</span><span><strong>{name || 'Vy'}</strong><small>Vlastní prostor</small></span></Link>
        <InfinityIcon className='cc-link' aria-hidden='true'/>
        <Link to='/workspace' className='cc-person is-partner'><span className='person-avatar'>{partner?.display_name ? partner.display_name.slice(0, 1) : <UserRound/>}</span><span><strong>{partner?.display_name || 'Partner'}</strong><small>{partner ? 'Vlastní hranice' : 'Čeká na pozvání'}</small></span></Link>
      </section>
      <details className='home-inventory'><summary><ShieldCheck size={15}/> Vaše data a soukromí<ChevronRight size={16}/></summary><DataInventory compact/><Button asChild variant='link'><Link to='/settings'>Nastavení & Soukromí<ArrowRight/></Link></Button></details>
    </>}
  </div></Shell>;
}