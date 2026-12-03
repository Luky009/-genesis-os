import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { learnFromSharedChat, type LearningResult } from '@/lib/genesis/clone-learning.functions';
import { LEARNING_DISCLAIMER, MAX_LEARNING_MESSAGES, insightLabels } from '@/lib/genesis/clone-learning';

/** Explicit, owner-private learning from the last shared messages. Nothing is saved without confirmation. */
export function CloneLearningPanel({ uid, ownLearning }: { uid: string; ownLearning: boolean }) {
  const learn = useServerFn(learnFromSharedChat); const qc = useQueryClient();
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<LearningResult | null>(null); const [pick, setPick] = useState<number[]>([]);
  async function start() {
    setBusy(true); setRes(null);
    try { const r = await learn(); setRes(r); if (r.kind === 'insights') setPick(r.insights.map((_, i) => i)); if (r.kind === 'blocked') toast.error(r.reason); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Analýza selhala.'); } finally { setBusy(false); }
  }
  async function save() {
    if (res?.kind !== 'insights' || !pick.length) return;
    const chosen = res.insights.filter((_, i) => pick.includes(i)).map(i => ({ type: i.type, statement: i.statement, confidence: i.confidence, entry_ids: i.entry_ids, conflict_key: i.conflict_key }));
    const { error } = await supabase.rpc('genesis_save_chat_insights' as never, { source_uuid: crypto.randomUUID(), insights: chosen } as never);
    if (error) toast.error(error.message); else { toast.success('Poznatky uloženy soukromě do vaší paměti.'); setRes(null); void qc.invalidateQueries({ queryKey: ['genesis', uid] }); }
  }
  return <section className='content-section'>
    <h2>Učení klonu ze společného chatu</h2>
    <p className='text-sm text-muted-foreground'>Na vaše kliknutí analyzuje posledních {MAX_LEARNING_MESSAGES} sdílených zpráv. Funguje jen tehdy, když oba máte zapnutý souhlas s AI i s učením klonu. Soukromé zprávy, paměť ani analýzy druhého člena se nikdy nečtou. Uložené poznatky vidíte jen vy.</p>
    {!ownLearning && <p className='small-label mt-2'>Učení klonu máte vypnuté (Nastavení).</p>}
    <Button className='mt-3' disabled={busy || !ownLearning} onClick={() => void start()}><GraduationCap />{busy ? 'Probíhá…' : 'Analyzovat sdílené zprávy'}</Button>
    {res?.kind === 'safety' && <div className='notice mt-3'><p>Ve zprávách je možný signál ohrožení. Analýza neproběhla. Při bezprostředním ohrožení volejte {res.contacts.map(c => `${c.label} ${c.phone}`).join(' · ')}.</p></div>}
    {res?.kind === 'insights' && <div className='mt-3'>
      <p className='notice'>{LEARNING_DISCLAIMER}</p>
      {res.redactions > 0 && <p className='small-label'>Odstraněno kontaktních údajů: {res.redactions}</p>}
      {res.insights.length === 0 ? <p className='text-sm'>Žádné doložené poznatky.</p> : res.insights.map((i, n) => <label key={n} className='checkbox-line import-item'>
        <input type='checkbox' checked={pick.includes(n)} onChange={e => setPick(e.target.checked ? [...pick, n] : pick.filter(x => x !== n))} />
        <span><strong>{insightLabels[i.type]}</strong> · jistota {i.confidence} · neověřeno{i.conflict_key ? ` · rozpor „${i.conflict_key}“` : ''}<br />{i.statement}<br /><small>Autor zpráv: {i.authors.join(', ')} · {i.occurred_on} · zpráv: {i.entry_ids.length}</small></span></label>)}
      {res.insights.length > 0 && <Button className='mt-2' disabled={!pick.length} onClick={() => void save()}><Save />Uložit vybrané soukromě</Button>}
    </div>}
  </section>;
}