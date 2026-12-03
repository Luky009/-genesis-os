import { useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { Archive, FileText, LockKeyhole, ShieldCheck, Trash2, PenLine, CircleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useGenesis } from './provider';
import { Shell, PageTitle, Loading } from './shell';
import { claimLabels, certaintyLabels, sensitivityLabels, reviewLabels, filterRecords, pageRef, type MemoryFilter } from '@/lib/genesis/memory';
import { ArchiveImport } from './archive-import';
import { archiveLink, deleteMemorySource } from '@/lib/genesis/archive.functions';

function useMemoryData(userId: string | undefined) {
  return useQuery({ queryKey: ['genesis', userId, 'memory'], enabled: Boolean(userId), queryFn: async () => {
    if (!userId) throw new Error('Přihlaste se.');
    const [s, r, c, a] = await Promise.all([
      supabase.from('memory_sources').select('*').eq('owner_id', userId).order('created_at'),
      supabase.from('memory_records').select('*').eq('owner_id', userId),
      supabase.from('memory_corrections').select('*').order('created_at'),
      supabase.from('memory_artifacts').select('*').eq('owner_id', userId),
    ]);
    for (const x of [s, r, c, a]) if (x.error) throw new Error(x.error.message);
    return { sources: s.data ?? [], records: r.data ?? [], corrections: c.data ?? [], artifacts: a.data ?? [] };
  } });
}

export function MemoryEngineView() {
  const g = useGenesis(); const qc = useQueryClient();
  const q = useMemoryData(g.user?.id);
  const [f, setF] = useState<MemoryFilter>({ person: '', topic: '', from: '', to: '' });
  const [busy, setBusy] = useState(false);
  const getLink = useServerFn(archiveLink); const deleteSource = useServerFn(deleteMemorySource);
  const [fixFor, setFixFor] = useState<string | null>(null); const [fix, setFix] = useState('');
  const records = useMemo(() => filterRecords(q.data?.records ?? [], f), [q.data, f]);
  const people = [...new Set(q.data?.records.flatMap(r => r.people))]; const topics = [...new Set(q.data?.records.flatMap(r => r.topics))];
  const refresh = () => qc.invalidateQueries({ queryKey: ['genesis', g.user?.id, 'memory'] });
  async function act(job: () => Promise<void>, msg: string) { setBusy(true); try { await job(); await refresh(); toast.success(msg); } catch (e) { toast.error(e instanceof Error ? e.message : 'Akce se nezdařila.'); } setBusy(false); }

  if (q.error) return <Shell><div role='alert' className='notice danger'>Paměť nelze načíst.<Button variant='outline' onClick={() => void q.refetch()}>Zkusit znovu</Button></div></Shell>;
  if (g.loading || q.isPending) return <Shell><Loading /></Shell>;
  if (!g.user) return null;
  const uid = g.user.id;
  const consented = Boolean(g.data?.consent?.accepted);
  const hasOriginal = q.data?.artifacts.some(a => a.kind === 'pdf');
  async function openArtifact(artifactId: string, page = 1) { await act(async () => { const link = await getLink({ data: { artifactId, page } }); const a = document.createElement('a'); a.href = link.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); }, 'Soukromý odkaz na zdroj je platný jednu minutu.'); }
  async function submitFix(e: FormEvent, recordId: string) { e.preventDefault(); if (fix.trim().length < 3) return; await act(async () => { const { error } = await supabase.from('memory_corrections').insert({ record_id: recordId, author_id: uid, kind: 'correction', body: fix.trim() }); if (error) throw error; setFix(''); setFixFor(null); }, 'Oprava uložena soukromě.'); }

  return <Shell>
    <PageTitle eyebrow='GENESIS MEMORY' title='Vztahová historie · váš soukromý prostor' description='Pracovní společný kontext není potvrzením obou partnerů ani sdílením.' />
    <div className='notice'><LockKeyhole /><div><h2>Přístup pouze vlastníkovi</h2><p>Žádné diagnózy, hodnocení osobnosti ani určování viny. Původní výpovědi a odlišné verze zůstávají vedle sebe. Audit ukládá pouze metadata.</p></div></div>
    {!consented && <div className='notice danger'><ShieldCheck /><div><p>Zápis vyžaduje váš potvrzený souhlas.</p><Button asChild className='mt-2'><Link to='/onboarding'>Dokončit souhlas</Link></Button></div></div>}

    {!hasOriginal && <div className='notice'><Archive /><div><h2>Čeká na nahrání originálního archivu</h2><p>PDF/OCR dosud není připojeno. Starší pracovní souhrny nejsou náhradou celého 51stránkového archivu.</p></div></div>}
    <ArchiveImport consented={consented} sources={q.data?.sources ?? []} onSaved={refresh} />

    <section className='content-section'><h2><FileText size={18} /> Zdroje</h2>
      {q.data?.sources.length ? q.data.sources.map(s => <article key={s.id} className='import-item'>
        <div className='section-heading'><strong>{s.title}</strong><span className='small-label'>{q.data?.artifacts.some(a => a.source_id === s.id && a.kind === 'pdf') ? 'Originální PDF uloženo' : 'Originál není připojen'} · {s.perspective === 'one_sided' ? 'Jednostranný zdroj' : 'Vlastní'}</span></div>
        <p className='text-sm text-muted-foreground'>{s.origin_note}</p>
        <p className='small-label'>{s.period_start ?? '?'} – {s.period_end ?? '?'}{s.page_count ? ` · ${s.page_count} stran` : ''}</p>
        <p className='small-label'>{s.context_role === 'relationship_working' ? 'Společná vztahová historie / pracovní kontext · pouze vlastník' : 'Osobní kontext'} · dodavatel: {s.supplied_by === uid ? 'vy' : 'původní záznam bez ověřeného dodavatele'}{s.previous_source_id ? ` · navazuje na verzi ${s.previous_source_id.slice(0,8)}` : ''}</p>
        <div className='flex flex-wrap gap-2'>{q.data?.artifacts.filter(a => a.source_id === s.id).map(a => <Button key={a.id} variant='outline' size='sm' disabled={busy} onClick={() => void openArtifact(a.id)}><FileText />{a.kind === 'history_markdown' ? 'Historická paměť' : a.kind === 'readme' ? 'README importu' : a.kind.toUpperCase()} · zdroj</Button>)}
        <Button variant='outline' size='sm' disabled={busy || !consented} onClick={() => void act(async () => { const { error } = await supabase.from('memory_sources').update({ context_role: s.context_role === 'relationship_working' ? 'personal' : 'relationship_working' }).eq('id',s.id); if (error) throw error; }, 'Pracovní kontext změněn; přístup zůstává soukromý.')}>{s.context_role === 'relationship_working' ? 'Použít jako osobní' : 'Použít jako vztahový pracovní kontext'}</Button>
        <Button variant='ghost' size='sm' disabled={busy} onClick={() => { if (confirm('Smazat soukromé soubory, zdroj i všechny jeho záznamy?')) void act(async () => { await deleteSource({ data: { sourceId: s.id } }); }, 'Zdroj i soubory smazány.'); }}><Trash2 />Smazat zdroj</Button></div>
      </article>) : <p className='text-muted-foreground'>Zatím žádné zdroje.</p>}
    </section>

    <section className='content-section'><h2>Chronologie</h2>
      <div className='import-metadata'>
        <label className='field'><span>Osoba</span><select className='border rounded-md h-9 px-2 bg-background' value={f.person} onChange={e => setF({ ...f, person: e.target.value })}><option value=''>Všechny</option>{people.map(p => <option key={p}>{p}</option>)}</select></label>
        <label className='field'><span>Téma</span><select className='border rounded-md h-9 px-2 bg-background' value={f.topic} onChange={e => setF({ ...f, topic: e.target.value })}><option value=''>Všechna</option>{topics.map(p => <option key={p}>{p}</option>)}</select></label>
        <label className='field'><span>Od</span><Input type='date' value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></label>
        <label className='field'><span>Do</span><Input type='date' value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></label>
      </div>
      {records.length ? records.map(r => { const src = q.data?.sources.find(s => s.id === r.source_id); const fixes = q.data?.corrections.filter(c => c.record_id === r.id) ?? []; return <article key={r.id} className='import-item'>
        <div className='section-heading'><span className='small-label'><strong>{claimLabels[r.claim_type]}</strong> · {r.occurred_on ?? 'bez data'}</span><span className='small-label'>{certaintyLabels[r.certainty]} · {sensitivityLabels[r.sensitivity]} · {reviewLabels[r.review_status]}</span></div>
        {r.claim_type === 'direct_quote' ? <blockquote className='border-l-2 pl-3 italic'>„{r.body}“</blockquote> : <p>{r.claim_type !== 'paraphrase' && <CircleAlert size={14} className='inline mr-1' />}{r.body}</p>}
        <p className='small-label'>Zdroj: {src?.title ?? '—'} · {pageRef(r)}{src?.artifact_status === 'pending_upload' ? ' · originál zatím nepřipojen' : ''}{r.media_unavailable ? ' · média nedostupná' : ''}</p>
        <p className='small-label'>Evidence: {r.evidence_kind} · autor výpovědi: {r.source_author || 'neuveden'}{r.conflict_key ? ` · konfliktní verze: ${r.conflict_key}` : ''}</p>
        {q.data?.artifacts.filter(a => a.source_id === r.source_id && a.kind === 'pdf').map(a => <Button key={a.id} variant='link' size='sm' onClick={() => void openArtifact(a.id, r.page_from ?? 1)}>Otevřít originál · {pageRef(r)}</Button>)}
        {fixes.map(c => <p key={c.id} className='text-sm border-l-2 pl-3'>Doplnění · verze {c.revision} · {new Date(c.created_at).toLocaleString('cs-CZ')}: {c.body}</p>)}
        {fixFor === r.id ? <form onSubmit={e => void submitFix(e, r.id)} className='form-stack'><Textarea value={fix} maxLength={4000} onChange={e => setFix(e.target.value)} placeholder='Oprava nebo doplnění' /><Button type='submit' size='sm' disabled={busy}>Uložit opravu</Button></form>
          : <div className='flex gap-2'><Button variant='ghost' size='sm' disabled={!consented} onClick={() => setFixFor(r.id)}><PenLine />Opravit / doplnit</Button><Button variant='ghost' size='sm' disabled={busy} onClick={() => void act(async () => { const { error } = await supabase.from('memory_records').delete().eq('id', r.id); if (error) throw error; }, 'Záznam smazán.')}><Trash2 />Smazat</Button></div>}
      </article>; }) : <p className='text-muted-foreground'>Žádné záznamy pro tento výběr.</p>}
    </section>
  </Shell>;
}