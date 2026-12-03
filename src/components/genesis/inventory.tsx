import { Database, LockKeyhole, ArrowUpRight } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { inventory } from '@/lib/genesis/inventory';
import { useGenesis } from './provider';

const labels: Record<string, string> = { memory: 'Vzpomínky', import: 'Potvrzení importu', checkin: 'Check-iny', message: 'Zprávy', duel: 'Vyjasnění' };
export function DataInventory({ compact = false }: { compact?: boolean }) {
  const g = useGenesis();
  const data = inventory(g.data?.entries ?? [], g.user?.id ?? '');
  return <section className={`data-inventory ${compact ? 'compact' : ''}`} aria-label='Datový inventář'>
    <div className='section-heading'><h2><Database size={18}/> Datový inventář</h2>{compact && <Button asChild variant='ghost' size='sm'><Link to='/import' aria-label='Otevřít datový inventář'><ArrowUpRight/></Link></Button>}</div>
    {g.loading ? <p role='status'>Načítám vaše záznamy…</p> : g.error ? <p role='alert'>Inventář není dostupný. Počty nelze ověřit.</p> : !g.user ? <p className='inventory-empty'>Zatím bez importu · ukázky nejsou uložená data.</p> : <>
      <p className='inventory-caption'><LockKeyhole size={13}/> Pouze vaše záznamy · {data.imported ? `${data.imported} importovaných položek` : 'zatím bez importu'}</p>
      <dl className='inventory-grid'>{data.categories.map(c => <div key={c.kind}><dt>{labels[c.kind]}</dt><dd>{c.count}<small>{c.count === 0 ? 'Prázdná kategorie' : 'uloženo'}</small></dd></div>)}{!compact && <><div><dt>Vlastní profil</dt><dd>{g.data?.profile ? 1 : 0}</dd></div><div><dt>Odpovědi dotazníku</dt><dd>{g.data?.answers.length ?? 0}</dd></div><div><dt>Auditní události</dt><dd>{g.data?.audit.length ?? 0}<small>Posledních nejvýše 200</small></dd></div></>}</dl>
      {!compact && <div className='inventory-sources'><h3>Zdroje záznamů</h3>{data.sources.length ? data.sources.map(s => <div key={s.source}><span>{s.source}</span><strong>{s.count}</strong></div>) : <p>Zatím bez zdrojů.</p>}</div>}
    </>}
  </section>;
}