import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Activity, Archive, ArrowRight, BookHeart, Brain, Check, ChevronRight, Cloud, Frown, Heart, Infinity as InfinityIcon, LockKeyhole, Meh, MessageCircle, Scale, Settings2, ShieldCheck, Smile, Sun, UserRound, Mic, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useGenesis } from './provider';
import { Shell, Loading } from './shell';
import { DataInventory } from './inventory';
import { InfinityMark } from './infinity-mark';
import './companion-reference.css';

const moods = [{ label: 'Náročně', icon: Frown }, { label: 'Nic moc', icon: Cloud }, { label: 'Tak napůl', icon: Meh }, { label: 'Dobře', icon: Smile }, { label: 'Skvěle', icon: Sun }];
const modules = [
  { to: '/chat', title: 'Genesis Chat', caption: 'Soukromá komunikace', icon: MessageCircle, tone: 'cyan' },
  { to: '/intelligence', title: 'AI Klony', caption: 'Reflexe a simulace', icon: Brain, tone: 'violet' },
  { to: '/memory', title: 'Paměť a učení', caption: 'Historie a dlouhodobý kontext', icon: Archive, tone: 'violet' },
  { to: '/heart-week', title: 'Heart Week', caption: 'Společné cíle a dohody', icon: Heart, tone: 'pink' },
  { to: '/duel', title: 'Analýzy a vzorce', caption: 'Vyjasnění bez obviňování', icon: Activity, tone: 'cyan' },
  { to: '/memories', title: 'Archiv vzpomínek', caption: 'Co si chcete uchovat', icon: BookHeart, tone: 'violet' },
  { to: '/profiles', title: 'Profil a identita', caption: 'Vaše vlastní nastavení', icon: UserRound, tone: 'cyan' },
  { to: '/settings', title: 'Nastavení a soukromí', caption: 'Souhlasy a ochrana dat', icon: Settings2, tone: 'pink' },
] as const;

export function Dashboard() {
  const g = useGenesis();
  const demo = !g.user;
  const [mood, setMood] = useState(3);
  const [busy, setBusy] = useState(false);
  const own = g.data?.entries.filter(e => e.owner_id === g.user?.id) ?? [];
  const latest = own.find(e => e.kind === 'checkin');
  const name = g.data?.profile?.display_name;
  const partner = g.data?.members.find(m => m.user_id !== g.user?.id);
  async function quick() {
    if (!g.user) return;
    setBusy(true);
    await g.run(() => g.add({ kind: 'checkin', title: moods[mood]?.label ?? 'Dobře', body: 'Rychlý check-in', payload: { mood: mood + 1 }, shared: false, couple_id: g.pair }), 'Check-in zůstává soukromý.');
    setBusy(false);
  }
  return <Shell><div className='companion-beta'>
    <header className='cb-hero'>
      <div className='cb-brand'>GENESIS OS</div>
      <div className='cb-orbit' aria-hidden='true'><InfinityMark/></div>
      <div className='cb-subtitle'>Etapa 4.0 · Genesis Companion</div>
      <div className='cb-meta'>Vztah · Komunikace · AI Klony · Paměť · Emoce · Analýza · Kontrola</div>
      <div className='cb-status'><span>BluePurple design</span><span>Soukromí na prvním místě</span><span>Companion beta</span></div>
    </header>
    {g.loading ? <Loading/> : <>
      {demo ? <div className='cb-consent'><ShieldCheck size={16}/><span>Ukázkový režim · žádná osobní data nejsou zobrazena.</span><Button asChild variant='link' size='sm'><Link to='/auth'>Přihlásit se<ArrowRight/></Link></Button></div> : !g.data?.consent?.accepted ? <div className='cb-consent'><ShieldCheck size={16}/><span>Nejdříve potvrďte vlastní souhlas.</span><Button asChild variant='link' size='sm'><Link to='/onboarding'>Nastavit souhlas<ArrowRight/></Link></Button></div> : null}
      <div className='cb-section-head'><div><h2>Ovládací centrum</h2><p>Vyberte modul Genesis OS</p></div><span className='cb-meta'>8 modulů</span></div>
      <nav className='cb-grid' aria-label='Moduly Genesis OS'>{modules.map(({ to, title, caption, icon: Icon, tone }) => <Link key={to} to={to} className={`cb-card ${tone}`}><span className='cb-card-top'><span className='cb-icon'><Icon aria-hidden='true'/></span><ChevronRight className='cb-arrow'/></span><strong>{title}</strong><small>{caption}</small></Link>)}</nav>
      <div className='cb-lower'>
        <section className='cb-panel' aria-labelledby='cb-checkin-title'>
          <h3 id='cb-checkin-title'><Activity size={17}/> Jak se dnes cítíte? <span style={{marginLeft:'auto',fontSize:10,color:'#8da7cb',fontWeight:400}}><LockKeyhole size={12} style={{display:'inline',verticalAlign:'middle'}}/> Jen pro vás</span></h3>
          <p>Krátký soukromý check-in. Záznam se nesdílí s druhým členem.</p>
          <div className='cb-moods' aria-label='Vaše nálada'>{moods.map(({ label, icon: Icon }, i) => <button type='button' key={label} className='cb-mood' aria-pressed={mood === i} onClick={() => setMood(i)}><Icon/><span>{label}</span></button>)}</div>
          {demo ? <Button asChild className='cb-action'><Link to='/auth'>Můj první check-in<ArrowRight/></Link></Button> : <button className='cb-action' disabled={busy || !g.data?.consent?.accepted} onClick={() => void quick()}>{busy ? 'Ukládám…' : 'Zaznamenat náladu'} {busy ? <Activity size={14}/> : <Check size={14}/>}</button>}
          {latest && <p style={{marginTop:10}}>Poslední záznam: <strong style={{color:'#dbeaff'}}>{latest.title}</strong> · {new Date(latest.created_at).toLocaleDateString('cs-CZ')}</p>}
        </section>
        <section className='cb-panel' aria-label='Váš společný prostor'>
          <h3><InfinityIcon size={18}/> Váš prostor</h3>
          <p>Dva samostatné profily. Sdílení pouze na základě výslovného souhlasu.</p>
          <div className='cb-pair'>
            <Link to='/profiles' className='cb-person'><span className='cb-avatar'>{name ? name.slice(0,1) : <UserRound size={17}/>}</span><span><strong>{name || 'Vy'}</strong><small>Vlastní profil</small></span></Link>
            <span className='cb-pair-mark'>∞</span>
            <Link to='/workspace' className='cb-person'><span className='cb-avatar'>{partner?.display_name ? partner.display_name.slice(0,1) : <UserRound size={17}/>}</span><span><strong>{partner?.display_name || 'Partner'}</strong><small>{partner ? 'Připojen' : 'Čeká na pozvání'}</small></span></Link>
          </div>
          <Button asChild variant='outline' size='sm' className='mt-5 w-full'><Link to='/workspace'>Spravovat společný prostor<ArrowRight/></Link></Button>
        </section>
      </div>
      <details className='home-inventory' style={{marginTop:14}}><summary><ShieldCheck size={15}/> Vaše data a soukromí<ChevronRight size={16}/></summary><DataInventory compact/><Button asChild variant='link'><Link to='/settings'>Nastavení soukromí<ArrowRight/></Link></Button></details>
      <footer className='cb-foot'><span><strong>GENESIS OS · COMPANION 1.0</strong><br/>Váš prostor. Vaše hranice. Vaše rozhodnutí.</span><span><Sparkles size={14} style={{display:'inline',verticalAlign:'middle'}}/> BluePurple interface</span></footer>
    </>}
  </div></Shell>;
}
