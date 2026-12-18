// Etapa 4.0 screens that had no route yet: Genesis – Asistent (/assistant),
// Analýzy & Vzorec (/analytics) and Archiv (/archive).
// Everything shown here comes from the signed-in user's real data
// (useGenesis entries + owner-scoped Supabase tables). No illustrative
// numbers from the mockup poster are ever rendered; empty states instead.
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import {
  Activity, Archive, ArrowRight, BarChart3, BookHeart, Brain, CalendarHeart,
  CheckSquare, ChevronRight, FileText, Heart, LockKeyhole, MessageCircle,
  Mic, MicOff, ScrollText, Send, ShieldCheck, Sparkles, UsersRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { object, type Entry } from '@/lib/genesis/data';
import { moduleLabels, type IntelligenceModule } from '@/lib/genesis/intelligence';
import { getHeartData } from '@/lib/genesis/heart.functions';
import { saveAssistantDraft } from '@/lib/genesis/assistant-draft';
import { useGenesis } from './provider';
import { Shell, PageTitle, Empty, Loading } from './shell';

const date = (value: string) =>
  new Date(value).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = (value: string) => new Date(value).toLocaleDateString('cs-CZ');

/* ------------------------------------------------------------------ */
/* Genesis – Asistent                                                  */
/* ------------------------------------------------------------------ */

type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w['SpeechRecognition'] ?? w['webkitSpeechRecognition'];
  return typeof ctor === 'function' ? (ctor as new () => SpeechRecognitionLike) : null;
}

const quickActions = [
  { to: '/chat', label: 'Shrň poslední konverzaci', hint: 'Otevře Chat — shrnutí si vyžádáte přímo v konverzaci s klonem.', icon: ScrollText },
  { to: '/intelligence', label: 'Analyzuj náladu a vztah', hint: 'Emotional Processor v AI Klonech, jen na vaše vyžádání.', icon: Activity },
  { to: '/heart-week', label: 'Naplánuj Heart Week', hint: 'Dobrovolné dohody a malé kroky na příští týden.', icon: CalendarHeart },
  { to: '/intelligence', label: 'Zeptej se AI klonů', hint: 'Simulace perspektivy — návrh AI, ne skutečný člověk.', icon: Brain },
  { to: '/checkin', label: 'Vytvoř úkol nebo připomínku', hint: 'Úkoly a připomínky aplikace zatím nemá; nejbližší je vlastní check-in záznam.', icon: CheckSquare },
] as const;

export function AssistantView() {
  const g = useGenesis();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const supported = speechRecognitionCtor() !== null;
  const voiceConsent = Boolean(g.data?.consent?.voice);

  useEffect(() => () => recognition.current?.stop(), []);

  function toggleVoice() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    setVoiceError('');
    const rec = new Ctor();
    rec.lang = 'cs-CZ';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) setText((current) => (current.trim() ? `${current.trim()} ${transcript}` : transcript));
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceError('Rozpoznávání hlasu se nepodařilo. Zkuste to znovu, nebo text napište.');
    };
    rec.onend = () => setListening(false);
    recognition.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setVoiceError('Mikrofon se nepodařilo spustit. Zkontrolujte oprávnění prohlížeče.');
    }
  }

  function go(to: '/chat' | '/intelligence') {
    saveAssistantDraft(text);
    void navigate({ to });
  }

  if (g.loading) return <Shell><Loading /></Shell>;
  return (
    <Shell>
      <PageTitle
        eyebrow="GENESIS – ASISTENT"
        title="Jsem Genesis. Jak ti můžu pomoct?"
        description="Asistent vás nasměruje na správnou obrazovku a přenese váš text dál. Sám žádné odpovědi nevymýšlí — analýzy i odpovědi klonů vznikají jen na vaše vyžádání v příslušných modulech."
      />
      <div className="g4-stack">
        <section className="content-section" aria-labelledby="assistant-actions">
          <h2 id="assistant-actions"><Sparkles size={18} /> Rychlé akce</h2>
          <div className="g4-actions">
            {quickActions.map(({ to, label, hint, icon: Icon }) => (
              <Link key={label} to={to} className="g4-action">
                <span className="g4-action-icon"><Icon size={18} /></span>
                <span className="g4-action-text"><strong>{label}</strong><small>{hint}</small></span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>

        <section className="content-section" aria-labelledby="assistant-voice">
          <h2 id="assistant-voice"><Mic size={18} /> Napsat nebo nadiktovat</h2>
          <label className="field">
            <span>Vaše zpráva nebo otázka</span>
            <Textarea
              rows={3}
              maxLength={2000}
              placeholder="Např. Jak jsme na tom s komunikací tento týden?"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {voiceError && <p role="alert" className="notice danger">{voiceError}</p>}
          {!supported ? (
            <p className="g4-note"><MicOff size={14} /> Tento prohlížeč hlasový vstup (Web Speech API) nepodporuje. Text můžete napsat ručně.</p>
          ) : !voiceConsent ? (
            <p className="g4-note">
              <LockKeyhole size={14} /> Hlas je opt-in a zatím ho nemáte povolený. Mikrofon se nikdy nespouští na pozadí —
              povolíte ho v <Link to="/settings">Nastavení &amp; Soukromí</Link>.
            </p>
          ) : (
            <p className="g4-note"><ShieldCheck size={14} /> Dikování běží jen po stisknutí tlačítka, v tomto prohlížeči. Přepis se vloží do pole výše, nic se samo neodesílá.</p>
          )}
          <div className="g4-row">
            {supported && voiceConsent && (
              <Button type="button" variant={listening ? 'destructive' : 'outline'} onClick={toggleVoice} aria-pressed={listening}>
                <Mic size={16} /> {listening ? 'Poslouchám… zastavit' : 'Diktovat'}
              </Button>
            )}
            <Button type="button" disabled={!text.trim()} onClick={() => go('/chat')}>
              <MessageCircle size={16} /> Pokračovat v chatu
            </Button>
            <Button type="button" variant="outline" disabled={!text.trim()} onClick={() => go('/intelligence')}>
              <Brain size={16} /> Zeptat se v AI Klonech
            </Button>
          </div>
          {!text.trim() && <p className="g4-note">Nejdřív napište nebo nadiktujte text — přenese se do pole na cílové obrazovce, odeslání zůstává na vás.</p>}
        </section>
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Analýzy & Vzorec                                                    */
/* ------------------------------------------------------------------ */

const moodLabels = ['Náročně', 'Nic moc', 'Tak napůl', 'Dobře', 'Skvěle'];
const kindLabels: Record<string, string> = {
  checkin: 'Check-iny', message: 'Zprávy', memory: 'Vzpomínky', duel: 'Vyjasnění (Duel)', clone_thread: 'Vlákna klonů', import: 'Importy',
};

function Stat({ label, value, hint }: { label: string; value: number; hint?: string | undefined }) {
  return (
    <div className="g4-stat">
      <strong>{value.toLocaleString('cs-CZ')}</strong>
      <span>{label}</span>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function AnalyticsView() {
  const g = useGenesis();
  const uid = g.user?.id ?? '';
  const fetchHeart = useServerFn(getHeartData);

  const extra = useQuery({
    queryKey: ['genesis', uid, 'analytics'],
    enabled: Boolean(uid),
    queryFn: async () => {
      const [runs, clones, records] = await Promise.all([
        supabase.from('intelligence_runs').select('id,module,created_at,record_ids').eq('owner_id', uid).order('created_at', { ascending: false }).limit(10),
        supabase.from('ai_clones').select('id,enabled').eq('owner_id', uid),
        supabase.from('memory_records').select('id', { count: 'exact', head: true }).eq('owner_id', uid),
      ]);
      for (const r of [runs, clones, records]) if (r.error) throw new Error(r.error.message);
      return { runs: runs.data ?? [], clones: clones.data ?? [], recordCount: records.count ?? 0 };
    },
  });
  const heart = useQuery({
    queryKey: ['genesis', uid, 'heart'],
    enabled: Boolean(uid),
    queryFn: () => fetchHeart(),
  });

  if (g.loading) return <Shell><Loading /></Shell>;
  const entries = g.data?.entries ?? [];
  const own = entries.filter((e) => e.owner_id === uid);
  const checkins = own.filter((e) => e.kind === 'checkin');
  const since30 = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const checkins30 = checkins.filter((e) => new Date(e.created_at).getTime() >= since30);

  // Real mood averages per day for the last 14 days (own check-ins only).
  const moodDays = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (13 - i));
    const next = new Date(d);
    next.setDate(next.getDate() + 1);
    const values = checkins
      .filter((e) => {
        const t = new Date(e.created_at).getTime();
        return t >= d.getTime() && t < next.getTime();
      })
      .map((e) => object(e.payload)['mood'])
      .filter((m): m is number => typeof m === 'number' && m >= 1 && m <= 5);
    return {
      label: d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' }),
      avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      count: values.length,
    };
  });
  const hasMood = moodDays.some((d) => d.avg !== null);

  const byKind = Object.keys(kindLabels)
    .map((kind) => ({ kind, label: kindLabels[kind] ?? kind, count: own.filter((e) => e.kind === kind).length }))
    .filter((k) => k.count > 0);
  const maxKind = Math.max(1, ...byKind.map((k) => k.count));
  const sharedCount = entries.filter((e) => e.shared).length;
  const latestWeek = heart.data?.weeks[0];

  return (
    <Shell>
      <PageTitle
        eyebrow="ANALÝZY & VZOREC"
        title="Analýzy & Vzorec"
        description="Přehled z vašich skutečných záznamů — check-inů, zpráv, vzpomínek, uložených analýz a Heart Week. Žádné skóre vztahu ani odvozené procento tu nevzniká; vzorce hledají jen analýzy na vaše vyžádání."
      />
      <div className="g4-stack">
        <section className="content-section" aria-labelledby="analytics-stats">
          <h2 id="analytics-stats"><BarChart3 size={18} /> Vaše data v číslech</h2>
          <div className="g4-stats">
            <Stat label="Check-inů za 30 dní" value={checkins30.length} hint={`celkem ${checkins.length.toLocaleString('cs-CZ')}`} />
            <Stat label="Vašich zpráv" value={own.filter((e) => e.kind === 'message').length} />
            <Stat label="Vzpomínek" value={own.filter((e) => e.kind === 'memory').length} />
            <Stat label="Výslovně sdílených záznamů" value={sharedCount} hint="viditelných v páru" />
            <Stat label="Uložených analýz" value={extra.data?.runs.length ?? 0} hint={extra.isPending ? 'načítám…' : 'posledních 10 níže'} />
            <Stat label="AI klonů" value={extra.data?.clones.length ?? 0} hint={`${extra.data?.clones.filter((c) => c.enabled).length ?? 0} zapnutých`} />
            <Stat label="Záznamů v paměti" value={extra.data?.recordCount ?? 0} />
            <Stat label="Odpovědí v dotazníku" value={g.data?.answers.length ?? 0} />
          </div>
          {extra.isError && <p role="alert" className="notice danger">Analýzy, klony a paměť se nepodařilo načíst. Čísla z vašich záznamů výše platí dál.</p>}
        </section>

        <section className="content-section" aria-labelledby="analytics-mood">
          <h2 id="analytics-mood"><Activity size={18} /> Nálada z check-inů · posledních 14 dní</h2>
          {hasMood ? (
            <>
              <div className="g4-chart" role="img" aria-label="Průměrná nálada z vašich check-inů za posledních 14 dní">
                {moodDays.map((d) => (
                  <div key={d.label} className="g4-bar-wrap" title={d.avg === null ? `${d.label}: bez check-inu` : `${d.label}: průměr ${d.avg.toFixed(1)} z 5 (${d.count}×)`}>
                    <div className="g4-bar" style={{ height: d.avg === null ? '4%' : `${(d.avg / 5) * 100}%`, opacity: d.avg === null ? 0.25 : 1 }} />
                    <small>{d.label}</small>
                  </div>
                ))}
              </div>
              <p className="g4-note">Škála 1–5 ({moodLabels.join(' · ')}). Dny bez check-inu zůstávají prázdné — nic se nedopočítává.</p>
            </>
          ) : (
            <Empty>Zatím žádné check-iny s náladou za posledních 14 dní. <Link to="/checkin">Zaznamenat první check-in</Link></Empty>
          )}
        </section>

        <section className="content-section" aria-labelledby="analytics-kinds">
          <h2 id="analytics-kinds"><ScrollText size={18} /> Záznamy podle typu</h2>
          {byKind.length ? (
            <div className="g4-kinds">
              {byKind.map((k) => (
                <div key={k.kind} className="g4-kind">
                  <span>{k.label}</span>
                  <div className="g4-kind-track"><div className="g4-kind-fill" style={{ width: `${(k.count / maxKind) * 100}%` }} /></div>
                  <strong>{k.count.toLocaleString('cs-CZ')}</strong>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Zatím tu nejsou žádné vaše záznamy. Začněte třeba v <Link to="/chat">Chatu</Link> nebo <Link to="/checkin">check-inem</Link>.</Empty>
          )}
        </section>

        <section className="content-section" aria-labelledby="analytics-heart">
          <h2 id="analytics-heart"><Heart size={18} /> Heart Week</h2>
          {heart.isPending ? (
            <p className="g4-note">Načítám Heart Week…</p>
          ) : heart.isError || !heart.data ? (
            <p className="g4-note">Heart Week se nepodařilo načíst. <Link to="/heart-week">Otevřít Heart Week</Link></p>
          ) : heart.data.weeks.length === 0 ? (
            <Empty>Zatím žádný týden Heart Week. <Link to="/heart-week">Naplánovat první týden</Link></Empty>
          ) : (
            <>
              <div className="g4-stats">
                <Stat label="Týdnů celkem" value={heart.data.weeks.length} />
                <Stat label="Zaznamenaných výsledků" value={heart.data.outcomes.length} />
                <Stat label="Dohod" value={heart.data.agreements.length} />
                <Stat label="Čerpání odměn" value={heart.data.redemptions.length} />
              </div>
              {latestWeek && <p className="g4-note">Poslední týden od {day(latestWeek.week_start)}. <Link to="/heart-week">Otevřít Heart Week <ArrowRight size={13} /></Link></p>}
            </>
          )}
        </section>

        <section className="content-section" aria-labelledby="analytics-runs">
          <h2 id="analytics-runs"><Brain size={18} /> Poslední uložené analýzy</h2>
          {extra.data?.runs.length ? (
            <div className="g4-list">
              {extra.data.runs.map((r) => (
                <div key={r.id} className="g4-list-row">
                  <span><strong>{moduleLabels[r.module as IntelligenceModule] ?? r.module}</strong><small>{date(r.created_at)} · záznamů: {r.record_ids.length}</small></span>
                  <Link to="/intelligence">Otevřít <ChevronRight size={14} /></Link>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Zatím žádná uložená analýza. Vzniká jen na vaše vyžádání v <Link to="/intelligence">AI Klonech</Link> a ukládá se soukromě.</Empty>
          )}
        </section>
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Archiv – Bára × Lukáš                                               */
/* ------------------------------------------------------------------ */

type ArchiveTab = 'messages' | 'memories' | 'records';

function EntryRows({ items, empty }: { items: Entry[]; empty: React.ReactNode }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <div className="g4-list">
      {items.slice(0, 30).map((e) => (
        <article key={e.id} className="g4-list-row g4-entry">
          <span>
            <strong>{e.title || 'Záznam'}</strong>
            <small>{date(e.created_at)} · {e.shared ? 'sdílené v páru' : 'soukromé'}</small>
            {e.body && <span className="g4-snippet">{e.body.length > 180 ? `${e.body.slice(0, 180)}…` : e.body}</span>}
          </span>
          {e.shared ? <UsersRound size={15} aria-label="Sdílené" /> : <LockKeyhole size={15} aria-label="Soukromé" />}
        </article>
      ))}
      {items.length > 30 && <p className="g4-note">Zobrazeno posledních 30 z {items.length.toLocaleString('cs-CZ')} záznamů.</p>}
    </div>
  );
}

export function ArchiveView() {
  const g = useGenesis();
  const uid = g.user?.id ?? '';
  const [tab, setTab] = useState<ArchiveTab>('messages');

  const sources = useQuery({
    queryKey: ['genesis', uid, 'archive-sources'],
    enabled: Boolean(uid),
    queryFn: async () => {
      const [src, artifacts, records] = await Promise.all([
        supabase.from('memory_sources').select('id,title,source_kind,page_count,period_start,period_end,created_at').eq('owner_id', uid).order('created_at', { ascending: false }).limit(20),
        supabase.from('memory_artifacts').select('id', { count: 'exact', head: true }).eq('owner_id', uid),
        supabase.from('memory_records').select('id', { count: 'exact', head: true }).eq('owner_id', uid),
      ]);
      for (const r of [src, artifacts, records]) if (r.error) throw new Error(r.error.message);
      return { sources: src.data ?? [], artifactCount: artifacts.count ?? 0, recordCount: records.count ?? 0 };
    },
  });

  if (g.loading) return <Shell><Loading /></Shell>;
  const entries = g.data?.entries ?? [];
  const messages = entries.filter((e) => e.kind === 'message');
  const memories = entries.filter((e) => e.kind === 'memory');
  const records = entries.filter((e) => ['checkin', 'duel', 'import', 'clone_thread'].includes(e.kind));
  const shared = entries.filter((e) => e.shared);
  const partner = g.data?.members.find((m) => m.user_id !== uid);
  const tabs: { id: ArchiveTab; label: string; count: number; icon: typeof MessageCircle }[] = [
    { id: 'messages', label: 'Zprávy', count: messages.length, icon: MessageCircle },
    { id: 'memories', label: 'Vzpomínky', count: memories.length, icon: BookHeart },
    { id: 'records', label: 'Události a záznamy', count: records.length, icon: FileText },
  ];

  return (
    <Shell>
      <PageTitle
        eyebrow="ARCHIV"
        title={partner?.display_name ? `Archiv – vy × ${partner.display_name}` : 'Archiv'}
        description="Přehled toho, co v Genesis skutečně máte uložené: zprávy, vzpomínky, záznamy a zdroje paměti. Vidíte jen vlastní záznamy a ty, které partner výslovně sdílel — nic dalšího se tu neskrývá ani nedopočítává."
      />
      <div className="g4-stack">
        <section className="content-section" aria-labelledby="archive-overview">
          <h2 id="archive-overview"><Archive size={18} /> Přehled archivu</h2>
          <div className="g4-stats">
            <Stat label="Zpráv" value={messages.length} />
            <Stat label="Vzpomínek" value={memories.length} />
            <Stat label="Událostí a záznamů" value={records.length} />
            <Stat label="Výslovně sdílených" value={shared.length} hint="viditelných v páru" />
            <Stat label="Zdrojů paměti" value={sources.data?.sources.length ?? 0} hint={sources.isPending ? 'načítám…' : undefined} />
            <Stat label="Souborů a artefaktů" value={sources.data?.artifactCount ?? 0} />
            <Stat label="Záznamů v paměti" value={sources.data?.recordCount ?? 0} />
          </div>
          {sources.isError && <p role="alert" className="notice danger">Zdroje paměti se nepodařilo načíst. Záznamy níže platí dál.</p>}
          <div className="g4-row">
            <Button asChild variant="outline"><Link to="/memory">Paměť &amp; Učení <ArrowRight size={15} /></Link></Button>
            <Button asChild variant="outline"><Link to="/memories">Vzpomínky <ArrowRight size={15} /></Link></Button>
            <Button asChild variant="outline"><Link to="/import">Ruční import <ArrowRight size={15} /></Link></Button>
          </div>
        </section>

        <div className="mode-tabs" role="tablist" aria-label="Kategorie archivu">
          {tabs.map(({ id, label, count, icon: Icon }) => (
            <Button key={id} type="button" role="tab" aria-selected={tab === id} variant={tab === id ? 'default' : 'outline'} onClick={() => setTab(id)}>
              <Icon size={15} /> {label} ({count.toLocaleString('cs-CZ')})
            </Button>
          ))}
        </div>

        <section className="content-section" aria-live="polite">
          {tab === 'messages' && (
            <EntryRows items={messages} empty={<>Zatím žádné zprávy. Konverzace začne v <Link to="/chat">Chatu</Link>.</>} />
          )}
          {tab === 'memories' && (
            <EntryRows items={memories} empty={<>Zatím žádné vzpomínky. Přidáte je ve <Link to="/memories">Vzpomínkách</Link> nebo přes <Link to="/import">import</Link>.</>} />
          )}
          {tab === 'records' && (
            <EntryRows items={records} empty={<>Zatím žádné check-iny, vyjasnění ani importy. Začít můžete <Link to="/checkin">check-inem</Link>.</>} />
          )}
        </section>

        <section className="content-section" aria-labelledby="archive-sources">
          <h2 id="archive-sources"><FileText size={18} /> Zdroje paměti a soubory</h2>
          {sources.isPending ? (
            <p className="g4-note">Načítám zdroje…</p>
          ) : sources.data?.sources.length ? (
            <div className="g4-list">
              {sources.data.sources.map((s) => (
                <div key={s.id} className="g4-list-row">
                  <span>
                    <strong>{s.title}</strong>
                    <small>
                      {s.source_kind}
                      {s.page_count ? ` · ${s.page_count} stran` : ''}
                      {s.period_start || s.period_end ? ` · ${s.period_start ?? '?'} – ${s.period_end ?? '?'}` : ''}
                      {` · nahráno ${day(s.created_at)}`}
                    </small>
                  </span>
                  <Link to="/memory">Otevřít <ChevronRight size={14} /></Link>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Zatím žádný nahraný zdroj paměti ani soubor. Správa zdrojů je v <Link to="/memory">Paměti &amp; Učení</Link>.</Empty>
          )}
          <p className="g4-note"><ShieldCheck size={14} /> Export a smazání všech dat najdete v <Link to="/settings">Nastavení &amp; Soukromí</Link>.</p>
        </section>
      </div>
    </Shell>
  );
}
