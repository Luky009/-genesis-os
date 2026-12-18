import { Link, useLocation } from '@tanstack/react-router';
import { Archive, BarChart3, Brain, LayoutDashboard, UsersRound, BookHeart, MessageCircle, Mic, Scale, ShieldCheck, Fingerprint, LogOut, ArrowUpRight, ChevronLeft, Heart, Activity, Settings, Menu, Infinity as InfinityIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetTrigger } from '@/components/ui/sheet';
import { useGenesis } from './provider';
import { InfinityMark } from './infinity-mark';

const nav = [
  { to: '/', label: 'Ovládací centrum', icon: LayoutDashboard },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/intelligence', label: 'AI Klony', icon: Brain },
  { to: '/memory', label: 'Paměť & Učení', icon: BookHeart },
  { to: '/assistant', label: 'Genesis – Asistent', icon: Mic },
  { to: '/analytics', label: 'Analýzy & Vzorec', icon: BarChart3 },
  { to: '/heart-week', label: 'Heart Week', icon: Heart },
  { to: '/archive', label: 'Archiv', icon: Archive },
  { to: '/checkin', label: 'Check-in', icon: Activity },
  { to: '/memories', label: 'Vzpomínky', icon: BookHeart },
  { to: '/profiles', label: 'Osobní profily', icon: UsersRound },
  { to: '/duel', label: 'Duel', icon: Scale },
  { to: '/explainer', label: 'Proč takto?', icon: Fingerprint },
  { to: '/audit', label: 'Auditní deník', icon: ShieldCheck },
  { to: '/settings', label: 'Nastavení & Soukromí', icon: Settings },
] as const;

export function Logo() {
  return <Link to='/' className='brand' aria-label='Genesis Infinity — přehled'>
    <InfinityMark className='brand-mark'/>
    <span><span className='brand-name'>GENESIS <em>OS</em></span><span className='brand-sub'>Váš prostor. Vaše hranice.</span></span>
  </Link>;
}

function Navigation({ close, label }: { close: () => void; label: string }) {
  const location = useLocation();
  return <nav aria-label={label}>{nav.map(({ to, label: text, icon: Icon }, index) => <div key={to}>
    {index === 1 && <div className='nav-group-label'>MODULY GENESIS</div>}
    {index === 8 && <div className='nav-group-label'>VAŠE PERSPEKTIVA</div>}
    {index === 12 && <div className='nav-group-label'>DŮVĚRA A SOUKROMÍ</div>}
    <Button asChild variant='ghost' className={`nav-item ${location.pathname === to ? 'active' : ''}`}>
      <Link to={to} onClick={close} aria-current={location.pathname === to ? 'page' : undefined}><span className='nav-icon'><Icon/></span>{text}{location.pathname === to && <span className='nav-active-dot'/>}</Link>
    </Button>
  </div>)}</nav>;
}

function Account() {
  const g = useGenesis();
  return <><div className='sidebar-bottom'><ShieldCheck size={19}/><p>Blízkost začíná důvěrou.<br/><span>Vaše data. Vaše hranice.</span></p></div>
    <div className='sidebar-account'><div className='avatar'>{g.data?.profile?.display_name.slice(0, 1) || 'G'}</div>
      <div className='min-w-0'><strong>{g.data?.profile?.display_name || (g.user ? 'Váš účet' : 'Náhled Genesis')}</strong><small>{g.user ? 'Soukromý účet' : 'Bez přihlášení'}</small></div>
      {g.user ? <Button variant='ghost' size='icon' title='Odhlásit se' aria-label='Odhlásit se' onClick={() => void g.signOut()}><LogOut/></Button> : <Button asChild variant='ghost' size='icon'><Link to='/auth' aria-label='Přihlásit se' title='Přihlásit se'><ArrowUpRight/></Link></Button>}
    </div></>;
}

export function Shell({ children }: { children: ReactNode }) {
  const g = useGenesis();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <Sheet open={open} onOpenChange={setOpen}><div className='app-layout'>
    <a href='#genesis-main' className='skip-link'>Přejít na obsah</a>
    <div className='app-main'><header className='topbar'>
      <div className='topbar-leading'>{location.pathname === '/' ? <SheetTrigger asChild><Button variant='ghost' size='icon' aria-label='Všechny moduly'><Menu/></Button></SheetTrigger> : <Logo/>}</div>
      <div className='topbar-actions'><span className='privacy-state'><ShieldCheck size={14}/> Soukromý prostor</span>{g.user ? <Button asChild variant='ghost' size='icon' className='header-profile'><Link to='/profiles' aria-label='Můj profil' title='Můj profil'><span>{g.data?.profile?.display_name.slice(0, 1) || <UsersRound size={18}/>}</span></Link></Button> : <Button asChild variant='ghost' size='sm'><Link to='/auth'>Přihlásit se <ArrowUpRight/></Link></Button>}</div>
    </header><main id='genesis-main' tabIndex={-1} className='page-content'>{g.error ? <div role='alert' className='notice danger'>Data se nepodařilo načíst. <Button variant='outline' onClick={() => void g.refresh()}>Zkusit znovu</Button></div> : null}{children}</main>
      <footer className='app-footer'><span><InfinityIcon size={16}/> S respektem k vám oběma.</span><span>Není terapie, diagnóza ani krizová pomoc.</span></footer>
    </div>
    <nav className='bottom-nav' aria-label='Hlavní navigace'>
      {([['/', 'Domů', LayoutDashboard], ['/chat', 'Chat', MessageCircle]] as const).map(([to, text, Icon]) => <Button asChild variant='ghost' key={to}><Link to={to} aria-current={location.pathname === to ? 'page' : undefined}><Icon/><span>{text}</span></Link></Button>)}
      <Button asChild variant='ghost' className='dock-core'><Link to='/assistant' aria-current={location.pathname === '/assistant' ? 'page' : undefined} aria-label='Genesis – Asistent'><span className='dock-orb'><Mic/></span><span>Asistent</span></Link></Button>
      <Button asChild variant='ghost'><Link to='/memory' aria-current={location.pathname === '/memory' ? 'page' : undefined}><Archive/><span>Paměť</span></Link></Button>
      <SheetTrigger asChild><Button variant='ghost' aria-label='Všechny moduly'><Menu/><span>Více</span></Button></SheetTrigger>
    </nav>
    <SheetContent side='left' className='infinity-sheet' aria-describedby='infinity-nav-description'>
      <SheetTitle className='sr-only'>Navigace Genesis Infinity</SheetTitle><SheetDescription id='infinity-nav-description' className='sr-only'>Všechny moduly a nastavení vašeho prostoru.</SheetDescription>
      <Logo/><div className='workspace-label'><ShieldCheck size={12}/> VÁŠ BEZPEČNÝ PROSTOR</div><Navigation label='Všechny moduly' close={close}/><Account/>
    </SheetContent>
  </div></Sheet>;
}

export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: ReactNode }) {
  const location = useLocation();
  return <div className='page-heading'><div className='page-bar'>{location.pathname !== '/' && <Link to='/' className='page-back' aria-label='Zpět na přehled'><ChevronLeft/></Link>}<h1>{title}</h1></div><div className='page-hero'><div className='page-orb' aria-hidden='true'><InfinityMark/></div><div className='eyebrow'>{eyebrow}</div>{description && <p>{description}</p>}</div>{action}</div>;
}
export function Empty({ children }: { children: ReactNode }) { return <div className='empty-state'><BookHeart size={24}/><p>{children}</p></div>; }
export function Loading() { return <div role='status' className='empty-state'><InfinityIcon className='loading-mark' size={32} aria-hidden='true'/><span>Načítám váš prostor…</span></div>; }