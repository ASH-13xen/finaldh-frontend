import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpenText, Search, ListTree, FileQuestion, PieChart, NotebookPen, Star,
  Lightbulb, Info, Newspaper, Check, FileText, RotateCcw, Layers, Target, Clock, ChevronDown, List,
} from 'lucide-react';
import { cn } from '../components/tdh/ui/utils';
import { Ring } from '../components/tdh/reader/Reader';
import LoadingSpinner from '../components/LoadingSpinner';
import BookmarkButton from '../components/study/BookmarkButton';
import NoteModal from '../components/study/NoteModal';
import QuoteText from '../components/study/QuoteText';
import SelectionToNote from '../components/study/SelectionToNote';
import TopicBody, { KeyTerms, TopicImage } from '../components/economy/TopicBody';
import { fixText, topicTitle } from '../lib/economyText';
import { useReadingFont } from '../components/tdh/reader/readerPrefs';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '../components/tdh/ui/sheet';
import SourcePageModal from '../components/economy/SourcePageModal';
import TopicPyqsModal, { PyqEdgeTab } from '../components/economy/TopicPyqs';
import PyqHeatmap from '../components/economy/PyqHeatmap';
import PyqTrends from '../components/economy/PyqTrends';
import QuizRunner from './quiz/QuizRunner';
import QuizSummary from './quiz/QuizSummary';
import useBookmarks from '../lib/useBookmarks';
import { listItems, deleteItem } from '../lib/studyApi';
import { peekJump, clearJump } from '../lib/studyJump';
import {
  listThemes, getTheme, getThemePyqs, getTopic, searchTopics, getRevision, setProgress, SOURCE_LABEL,
  getMasterSubject, isEconomySubject,
} from '../lib/economyApi';

// ---------------------------------------------------------------------------
// Economy Master File — the 144-page master PDF turned into a theme-wise study module. Since the
// Master File hub (sections/MasterFile.jsx) the same screen shows every subject's Master File:
// the hub sets the subject in lib/economyApi. Economy mixes three sets of notes (Forum / Part B /
// Vision); the other subjects are one set of test notes, so they group by test ("Test 22", "F-21")
// and show each topic's answer letter instead.
//   Home   : theme cards with my progress, "continue", revision due, search across topics
//   Theme  : sticky bar (Topics · PYQs · Progress · Notes · Bookmarks) over topic cards that
//            keep the PDF's bold / highlights / ✓✕ marks, with read→revised→mastered tracking,
//            bookmarks + notes (shared with My Notes) and the original PDF page on demand.
// ---------------------------------------------------------------------------

const TABS = [
  { key: 'topics', label: 'Topics', icon: ListTree },
  { key: 'pyqs', label: 'PYQs', icon: FileQuestion },
  { key: 'progress', label: 'Progress', icon: PieChart },
  { key: 'notes', label: 'Notes', icon: NotebookPen },
  { key: 'bookmarks', label: 'Bookmarks', icon: Star },
];

// Soft card shadow shared with the PYQ & TDH Research pages.
const CARD = 'rounded-2xl border border-border-default bg-surface shadow-[0_1px_2px_rgba(31,26,20,0.04),0_12px_32px_-22px_rgba(31,26,20,0.18)]';
const WRAP = 'w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8';
const PRIMARY_BTN = 'inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand text-text-on-accent text-[14px] font-semibold cursor-pointer hover:bg-brand-hover transition-colors';
const OUTLINE_BTN = 'inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-border-default bg-surface text-text-secondary text-[14px] font-semibold cursor-pointer hover:border-brand/50 hover:text-text-primary transition-colors';
const EmptyState = ({ icon: Icon, text, children }) => (
  <div className={`${CARD} border-dashed shadow-none text-center px-6 py-14 space-y-3`}>
    <span className="mx-auto grid size-12 place-items-center rounded-xl bg-sunken text-text-tertiary"><Icon className="size-6" /></span>
    <p className="text-[15.5px] text-text-secondary max-w-md mx-auto">{text}</p>
    {children}
  </div>
);
const Eyebrow = ({ children, className = '' }) => (
  <p className={`text-[12px] font-semibold uppercase tracking-[0.14em] text-text-tertiary ${className}`}>{children}</p>
);

const STATUS = {
  read: { label: 'Read', cls: 'bg-status-info-bg text-status-info-text border-status-info-text/30' },
  revised: { label: 'Revised', cls: 'bg-status-warning-bg text-status-warning-text border-status-warning-text/30' },
  mastered: { label: 'Mastered', cls: 'bg-status-success-bg text-status-success-text border-status-success-text/30' },
};

const PREFS_KEY = 'economy_prefs_v1';
const PREFS_DEFAULT = { plain: false, outline: false, size: 'md', sans: false };
const loadPrefs = () => {
  try { return { ...PREFS_DEFAULT, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { return PREFS_DEFAULT; }
};

// Reading text size + font for the notes, applied as CSS variables that TopicBody reads.
const TEXT_SIZES = { sm: '15.5px', md: '17px', lg: '19px' };
const SERIF = "'Literata', 'Source Serif 4', Georgia, serif";
const readingVars = (prefs) => ({
  '--em-fs': TEXT_SIZES[prefs.size] || TEXT_SIZES.md,
  '--em-font': prefs.sans ? 'inherit' : SERIF,
});

// Each chapter mixes topics from three sets of notes. Read them set by set, in the notes' own order.
const SOURCE_ORDER = ['forum', 'partB', 'vision'];
const SOURCE_FULL = { forum: 'Forum notes', partB: 'Part B notes', vision: 'Vision notes' };
const sourceRank = (s) => { const i = SOURCE_ORDER.indexOf(s); return i < 0 ? 99 : i; };
const testLabel = (ref) => (ref ? ref.replace(/^TEST\s*-?\s*/i, 'Test ') : '');
// Grouping / label for a topic: its notes set for Economy, its test for the other subjects.
// Geography notes also carry a sub-theme ("1.1 Universe and Solar System"), which reads better than the test.
const groupOf = (t) => (isEconomySubject() ? t.source : t.section || t.testRef || '');
const groupLabel = (g) => (isEconomySubject() ? SOURCE_FULL[g] || SOURCE_LABEL[g] : testLabel(g) || 'Notes');
const srcLabel = (t) => (isEconomySubject() ? SOURCE_LABEL[t.source] : testLabel(t.testRef));
const sortForReading = (list) => (!isEconomySubject() ? [...list].sort((a, b) => a.order - b.order) : [...list].sort((a, b) =>
  sourceRank(a.source) - sourceRank(b.source)
  || (a.number ?? 1e6) - (b.number ?? 1e6)
  || a.order - b.order));
const savePrefs = (p) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* private mode */ } };

const emRef = (topicId) => ({ refType: 'em_topic', economyTopicId: topicId });
const isDue = (p) => p && p.status !== 'mastered' && p.nextReviewAt && new Date(p.nextReviewAt) <= new Date();
const relDays = (d) => {
  const days = Math.round((new Date(d).getTime() - Date.now()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
};

// Height of the app's sticky navbar, so our bar can stick right under it.
const useNavHeight = () => {
  const [h, setH] = useState(64);
  useEffect(() => {
    const nav = document.querySelector('nav');
    if (!nav) return undefined;
    const update = () => setH(nav.getBoundingClientRect().height);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);
  return h;
};

const Chip = ({ active, onClick, children, title }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-pressed={active}
    className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 ${
      active ? 'bg-brand text-text-on-accent border-brand shadow-sm' : 'bg-surface text-text-secondary border-border-default hover:border-brand/50 hover:text-text-primary'
    }`}
  >
    {children}
  </button>
);

const ProgressBar = ({ parts, total, className = 'h-1.5' }) => (
  <div className={`w-full bg-sunken rounded-full overflow-hidden flex ${className}`}>
    {parts.map(([n, cls], i) => (
      <div key={i} className={cls} style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
    ))}
  </div>
);

export default function EconomyMaster({ onHub, hubLabel = 'All Master Files', initialJump = null }) {
  const [view, setView] = useState(() => {
    const j = initialJump || peekJump('economy_master');
    return j?.themeKey ? { kind: 'theme', key: j.themeKey, tab: 'topics', focus: j.topicId || null } : { kind: 'home' };
  });

  // A jump from My Notes may carry only the topic id — resolve its theme.
  useEffect(() => {
    const j = initialJump || peekJump('economy_master');
    if (!j) return;
    if (!initialJump) clearJump();
    if (j.themeKey || !j.topicId) return;
    getTopic(j.topicId)
      .then(({ topic }) => setView({ kind: 'theme', key: topic.themeKey, tab: 'topics', focus: topic._id }))
      .catch(() => {});
  }, [initialJump]);

  const openTheme = useCallback((key, extra = {}) => {
    setView({ kind: 'theme', key, tab: 'topics', focus: null, ...extra });
    window.scrollTo({ top: 0 });
  }, []);

  if (view.kind === 'theme') {
    return (
      <ThemeView
        key={view.key}
        themeKey={view.key}
        initialTab={view.tab}
        focus={view.focus}
        onBack={() => { setView({ kind: 'home' }); window.scrollTo({ top: 0 }); }}
      />
    );
  }
  return <HomeView onOpenTheme={openTheme} onHub={onHub} hubLabel={hubLabel} />;
}

// ============================================================================ home

const SUBJECT_COPY = {
  economy: { blurb: (n, c) => `${n} topics across ${c} syllabus chapters — Forum, Part B and Vision notes merged chapter by chapter, with our own research on every topic.`, search: 'SDF, Phillips curve, FRBM' },
  polity: { blurb: (n, c) => `${n} topics across ${c} themes — test notes arranged theme by theme, with the answer to every question.`, search: 'Preamble, Article 356, Anti-defection' },
  environment: { blurb: (n, c) => `${n} topics across ${c} themes — test notes arranged theme by theme, with the answer to every question.`, search: 'Keeling curve, Ramsar, wet-bulb' },
  geography: { blurb: (n, c) => `${n} topics across ${c} themes — test notes arranged by sub-theme, with maps, tables, peripheral knowledge and UPSC PYQs.`, search: 'Coriolis, Karewas, mica' },
};
const copyFor = () => {
  const s = getMasterSubject();
  if ((s.brand || 'default') !== 'default') {
    return {
      blurb: (n, c) => `${n} topics across ${c} themes — ${s.brandTitle}.`,
      search: SUBJECT_COPY[s.key]?.search || 'any topic',
    };
  }
  return SUBJECT_COPY[s.key] || { blurb: (n, c) => `${n} topics across ${c} themes.`, search: 'any topic' };
};

function HomeView({ onOpenTheme, onHub, hubLabel }) {
  const subj = getMasterSubject();
  const econ = isEconomySubject();
  const isCustomBrand = (subj.brand || 'default') !== 'default';
  const headingTitle = isCustomBrand ? subj.brandTitle : `${subj.title} Master File`;
  const [data, setData] = useState(null);
  const [due, setDue] = useState([]);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);

  useEffect(() => {
    Promise.all([listThemes(), getRevision()])
      .then(([t, r]) => { setData(t); setDue(r.due || []); })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return undefined;
    let alive = true;
    const id = setTimeout(() => {
      searchTopics(q).then((d) => { if (alive) setResults(d.results); }).catch(() => { if (alive) setResults([]); });
    }, 250);
    return () => { alive = false; clearTimeout(id); };
  }, [query]);

  if (error) return <div className="max-w-5xl mx-auto p-6 text-sm text-status-danger-text">{error}</div>;
  if (!data) return <div className="py-24 flex justify-center"><LoadingSpinner /></div>;

  const totals = data.themes.reduce((a, t) => {
    a.topics += t.topicCount;
    a.done += t.progress.read + t.progress.revised + t.progress.mastered;
    a.mastered += t.progress.mastered;
    return a;
  }, { topics: 0, done: 0, mastered: 0 });

  const dueByTheme = due.reduce((m, d) => ({ ...m, [d.themeKey]: [...(m[d.themeKey] || []), d] }), {});
  const coveredPct = totals.topics ? Math.round((totals.done / totals.topics) * 100) : 0;

  return (
    <div className={`${WRAP} py-6 sm:py-10 space-y-8 overflow-x-clip`}>
      {/* Hero: light panel with a thin brand strip, like the PYQ & TDH Research landing */}
      {onHub && (
        <button onClick={onHub} className="inline-flex items-center gap-2 h-10 -mb-3 text-[14px] font-semibold text-text-secondary hover:text-brand cursor-pointer">
          <ArrowLeft className="size-4" /> {hubLabel}
        </button>
      )}
      <header className={`relative overflow-hidden ${CARD} px-5 pt-8 pb-6 sm:px-10 sm:pt-10 sm:pb-8`}>
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-400" />
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft-bg px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand ring-1 ring-brand/15">
              <BookOpenText className="size-3.5" /> Prelims · {subj.title}
            </p>
            <h1 className="font-display text-[34px] sm:text-[46px] font-semibold leading-[1.05] tracking-[-0.02em] text-text-primary">
              {isCustomBrand ? headingTitle : <>{subj.title} <span className="text-brand">Master File</span></>}
            </h1>
            <p className="text-[16px] sm:text-[17px] leading-7 text-text-secondary">
              {copyFor().blurb(totals.topics, data.themes.length)}
            </p>
          </div>
          <div className="flex items-center gap-5 rounded-2xl border border-border-default bg-page/60 px-5 py-4 self-start lg:self-auto">
            <div className="relative grid place-items-center">
              <Ring value={coveredPct} size={64} done={coveredPct === 100} />
              <span className="absolute text-[15px] font-bold tabular-nums text-text-primary">{coveredPct}%</span>
            </div>
            <dl className="grid grid-cols-3 gap-5">
              {[[totals.done, 'Read'], [totals.mastered, 'Mastered'], [due.length, 'Due today']].map(([n, l]) => (
                <div key={l}>
                  <dd className="text-[22px] font-semibold tabular-nums text-text-primary leading-none">{n}</dd>
                  <dt className="mt-1.5 text-[12px] font-medium text-text-tertiary whitespace-nowrap">{l}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="relative mt-7">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-text-tertiary pointer-events-none" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => { const v = e.target.value; setQuery(v); if (v.trim().length < 2) setResults(null); }}
            placeholder={`Search all topics — e.g. ${copyFor().search}…`}
            className="w-full h-13 bg-page border border-border-default rounded-xl pl-12 pr-4 py-3.5 text-[16px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 transition"
          />
        </div>
        {results && (
          <div className="mt-2 rounded-xl border border-border-default bg-surface divide-y divide-border-default max-h-[60vh] overflow-y-auto">
            {results.length === 0 && <p className="px-4 py-4 text-[15px] text-text-tertiary">No topics match “{query}”.</p>}
            {results.map((r) => (
              <button
                key={r._id}
                onClick={() => onOpenTheme(r.themeKey, { focus: r._id })}
                className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-surface-raised cursor-pointer flex items-start gap-3"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-semibold text-text-primary">{r.title}</span>
                  <span className="block text-[13px] text-text-tertiary mt-0.5">{r.themeTitle}{econ ? ` · ${SOURCE_LABEL[r.source]}` : ''}</span>
                  {r.snippet && !r.inTitle && <span className="block text-[14px] text-text-secondary mt-1 line-clamp-2">{r.snippet}</span>}
                </span>
                <ArrowRight className="size-4 mt-1 text-text-tertiary flex-shrink-0" />
              </button>
            ))}
          </div>
        )}
      </header>

      {data.admin && data.themes.some((t) => !t.isPublished) && (
        <p className="text-[14px] text-status-warning-text bg-status-warning-bg rounded-xl px-4 py-3">
          Admin preview: themes marked “Draft” are hidden from students until you publish them in Master File Data.
        </p>
      )}

      {(data.resume || due.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {data.resume && (
            <button
              onClick={() => onOpenTheme(data.resume.themeKey, { focus: data.resume.topicId })}
              className={`group text-left ${CARD} border-brand/30 bg-gradient-to-br from-accent-soft-bg to-surface px-5 py-5 cursor-pointer hover:border-brand/60 hover:-translate-y-0.5 transition-all flex items-center gap-4`}
            >
              <span className="grid size-12 place-items-center rounded-xl bg-brand text-text-on-accent flex-shrink-0"><BookOpenText className="size-6" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-semibold uppercase tracking-[0.14em] text-brand">Continue where you left off</span>
                <span className="block font-display text-[20px] font-semibold text-text-primary mt-0.5 line-clamp-1">{data.resume.title}</span>
                <span className="block text-[14px] text-text-secondary">{data.themes.find((t) => t.key === data.resume.themeKey)?.title}</span>
              </span>
              <ArrowRight className="size-5 text-brand group-hover:translate-x-0.5 transition-transform flex-shrink-0" />
            </button>
          )}
          {due.length > 0 && (
            <div className={`${CARD} px-5 py-5 flex items-start gap-4`}>
              <span className="grid size-12 place-items-center rounded-xl bg-status-warning-bg text-status-warning-text flex-shrink-0"><RotateCcw className="size-6" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-status-warning-text">Due for revision today · {due.length}</p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {Object.entries(dueByTheme).map(([key, list]) => (
                    <button
                      key={key}
                      onClick={() => onOpenTheme(key, { tab: 'progress' })}
                      className="h-9 text-[14px] font-semibold px-3.5 rounded-full bg-status-warning-bg text-status-warning-text cursor-pointer hover:opacity-80"
                    >
                      {list[0].themeTitle} · {list.length}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <PyqTrends admin={data.admin} onOpenTheme={onOpenTheme} />

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <Eyebrow>Syllabus</Eyebrow>
            <h2 className="font-display text-[26px] sm:text-[30px] font-semibold text-text-primary leading-tight">Chapters</h2>
          </div>
          <p className="text-[14px] text-text-tertiary">{data.themes.length} chapters · {totals.topics} topics</p>
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.themes.map((t, i) => {
            const p = t.progress;
            const done = p.read + p.revised + p.mastered;
            return (
              <button
                key={t.key}
                onClick={() => onOpenTheme(t.key)}
                className={`group text-left ${CARD} p-5 sm:p-6 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[0_24px_50px_-28px_rgba(13,122,86,0.4)] transition-all cursor-pointer flex flex-col gap-4`}
              >
                <div className="flex items-start gap-4">
                  <span className="font-display text-[22px] font-semibold tabular-nums text-text-tertiary group-hover:text-brand transition-colors leading-none pt-1 w-8 flex-shrink-0">{String(i + 1).padStart(2, '0')}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-[19px] sm:text-[20px] font-semibold text-text-primary leading-snug group-hover:text-brand transition-colors">{fixText(t.title)}</h3>
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-sunken text-text-secondary"><Layers className="size-3.5" />{t.topicCount} topics</span>
                      {t.pyqTopicCount > 0 && <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200"><Target className="size-3.5" />{t.pyqTopicCount} PYQ-tagged</span>}
                      {!t.isPublished && <span className="text-[12px] font-bold uppercase px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text">Draft</span>}
                      {t.isPublished && t.due > 0 && <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text"><Clock className="size-3.5" />{t.due} due</span>}
                    </div>
                  </div>
                </div>
                {econ && (
                  <p className="text-[13px] text-text-tertiary pl-12">
                    {Object.entries(t.bySource).map(([s, n]) => `${SOURCE_LABEL[s]} ${n}`).join('  ·  ')}
                  </p>
                )}
                <div className="mt-auto pl-12 space-y-2">
                  <ProgressBar
                    className="h-2"
                    total={t.topicCount}
                    parts={[[p.mastered, 'bg-status-success-text'], [p.revised, 'bg-status-warning-text'], [p.read, 'bg-status-info-text']]}
                  />
                  <div className="flex items-center justify-between text-[13px] tabular-nums">
                    <span className="font-medium text-text-secondary">{done ? `${done}/${t.topicCount} read · ${p.mastered} mastered` : 'Not started'}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-brand opacity-0 group-hover:opacity-100 transition-opacity">Open <ArrowRight className="size-3.5" /></span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
      {data.themes.length === 0 && (
        <p className="text-[15px] text-text-tertiary text-center py-16">The {getMasterSubject().title} Master File isn’t published yet.</p>
      )}
    </div>
  );
}

// ============================================================================ theme

function ThemeView({ themeKey, initialTab, focus, onBack }) {
  const navH = useNavHeight();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(initialTab || 'topics');
  const [prefs, setPrefs] = useState(loadPrefs);
  const [source, setSource] = useState('');
  const [show, setShow] = useState('all');        // all | todo | due | pyq
  const [expanded, setExpanded] = useState(() => new Set());
  const [noteFor, setNoteFor] = useState(null);   // { topic, quote }
  const [pageFor, setPageFor] = useState(null);   // topic
  const [deck, setDeck] = useState(null);         // topics being revised
  const [flash, setFlash] = useState('');
  const [notesVersion, setNotesVersion] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  useReadingFont();
  const pendingFocus = useRef(focus);
  const bookmarks = useBookmarks('economy_master');

  useEffect(() => {
    getTheme(themeKey).then(setData).catch((e) => setError(e.message));
  }, [themeKey]);

  const updatePrefs = (patch) => setPrefs((p) => { const n = { ...p, ...patch }; savePrefs(n); return n; });

  const scrollToTopic = useCallback((id) => {
    setTab('topics');
    setSource('');
    setShow('all');
    setExpanded((s) => new Set(s).add(String(id)));
    setTimeout(() => {
      const el = document.getElementById(`em-topic-${id}`);
      if (!el) return;
      const y = el.getBoundingClientRect().top + window.scrollY - navH - 120;
      window.scrollTo({ top: y, behavior: 'smooth' });
      el.classList.add('ring-2', 'ring-brand');
      setTimeout(() => el.classList.remove('ring-2', 'ring-brand'), 1800);
    }, 60);
  }, [navH]);

  useEffect(() => {
    if (data && pendingFocus.current) {
      scrollToTopic(pendingFocus.current);
      pendingFocus.current = null;
    }
  }, [data, scrollToTopic]);

  const showFlash = (msg) => { setFlash(msg); setTimeout(() => setFlash(''), 1800); };

  const updateStatus = async (topicId, status) => {
    const prev = data.progress[topicId];
    setData((d) => ({ ...d, progress: { ...d.progress, [topicId]: status ? { ...(prev || {}), status } : undefined } }));
    try {
      const { progress } = await setProgress(topicId, status);
      setData((d) => ({ ...d, progress: { ...d.progress, [topicId]: progress || undefined } }));
      return progress;
    } catch (e) {
      setData((d) => ({ ...d, progress: { ...d.progress, [topicId]: prev } }));
      showFlash(e.message);
      return null;
    }
  };

  const topics = useMemo(() => data?.topics || [], [data]);
  const progress = useMemo(() => data?.progress || {}, [data]);
  const counts = useMemo(() => {
    const c = { read: 0, revised: 0, mastered: 0, due: 0, bySource: {} };
    for (const t of topics) {
      const p = progress[t._id];
      const s = (c.bySource[groupOf(t)] ||= { total: 0, done: 0 });
      s.total++;
      if (p?.status) { c[p.status]++; s.done++; }
      if (isDue(p)) c.due++;
    }
    return c;
  }, [topics, progress]);
  const done = counts.read + counts.revised + counts.mastered;

  const ordered = useMemo(() => sortForReading(topics), [topics]);
  const visible = useMemo(() => ordered.filter((t) => {
    if (source && groupOf(t) !== source) return false;
    const p = progress[t._id];
    if (show === 'todo') return !p?.status;
    if (show === 'due') return isDue(p);
    if (show === 'pyq') return t.pyqTags.length > 0 || t.pyqCount > 0;
    return true;
  }), [ordered, progress, source, show]);

  const sectionOrder = useMemo(() => [...new Set(ordered.map((t) => t.section).filter(Boolean))], [ordered]);
  const bookmarked = useMemo(() => topics.filter((t) => bookmarks.isBookmarked(emRef(t._id))), [topics, bookmarks]);

  if (error) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-3">
        <button onClick={onBack} className={OUTLINE_BTN}><ArrowLeft className="size-4" />All chapters</button>
        <p className="text-[15px] text-status-danger-text">{error}</p>
      </div>
    );
  }
  if (!data) return <div className="py-24 flex justify-center"><LoadingSpinner /></div>;

  const outline = prefs.outline;
  const isOpen = (id) => !outline || expanded.has(String(id));
  const toggleOpen = (id) => setExpanded((s) => { const n = new Set(s); const k = String(id); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  return (
    <div className="min-h-screen">
      {/* Sticky study bar — always on top while reading */}
      <div className="sticky z-40 bg-page/95 backdrop-blur border-b border-border-default shadow-[0_8px_24px_-20px_rgba(31,26,20,0.35)]" style={{ top: navH }}>
        <div className={`${WRAP} pt-3 sm:pt-4`}>
          <div className="flex items-center gap-3 sm:gap-4">
            <button onClick={onBack} className="size-11 flex items-center justify-center rounded-xl border border-border-default bg-surface hover:border-brand/50 hover:text-brand cursor-pointer text-text-secondary flex-shrink-0 transition-colors" aria-label="All chapters" title="All chapters">
              <ArrowLeft className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">{getMasterSubject().brand && getMasterSubject().brand !== 'default' ? getMasterSubject().brandTitle : `${getMasterSubject().title} Master File`}</p>
              <h1 className="font-display text-[20px] sm:text-[24px] font-semibold text-text-primary truncate leading-tight">{data.theme.title}</h1>
            </div>
            <div className="hidden md:flex items-center gap-3 flex-shrink-0">
              <div className="w-32 lg:w-56">
                <ProgressBar
                  className="h-2"
                  total={topics.length}
                  parts={[[counts.mastered, 'bg-status-success-text'], [counts.revised, 'bg-status-warning-text'], [counts.read, 'bg-status-info-text']]}
                />
              </div>
              <span className="text-[14px] font-semibold text-text-secondary tabular-nums whitespace-nowrap">{done}<span className="text-text-tertiary font-normal">/{topics.length} read</span></span>
              {counts.due > 0 && <span className="inline-flex items-center gap-1 text-[13px] font-semibold px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text whitespace-nowrap"><Clock className="size-3.5" />{counts.due} due</span>}
            </div>
            <button
              onClick={() => setTocOpen(true)}
              className="h-11 px-3 sm:px-4 inline-flex items-center gap-2 rounded-xl border border-border-default bg-surface text-[14px] font-semibold text-text-secondary hover:border-brand/50 hover:text-brand cursor-pointer flex-shrink-0 transition-colors"
              title="All topics in this chapter"
            >
              <List className="size-5" /><span className="hidden sm:inline">Contents</span>
            </button>
          </div>
          <div className="md:hidden flex items-center gap-2 mt-2">
            <ProgressBar
              className="h-1.5 flex-1"
              total={topics.length}
              parts={[[counts.mastered, 'bg-status-success-text'], [counts.revised, 'bg-status-warning-text'], [counts.read, 'bg-status-info-text']]}
            />
            <span className="text-[13px] font-semibold text-text-tertiary tabular-nums">{done}/{topics.length}</span>
            {counts.due > 0 && <span className="text-[12px] font-bold text-status-warning-text">· {counts.due} due</span>}
          </div>
          <nav className="flex gap-1 mt-2 -mb-px overflow-x-auto no-scrollbar" aria-label="Theme sections">
            {TABS.map((t) => {
              const badge = t.key === 'bookmarks' ? bookmarked.length : t.key === 'progress' && counts.due ? counts.due : null;
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  onClick={() => { setTab(t.key); window.scrollTo({ top: 0 }); }}
                  aria-current={tab === t.key ? 'page' : undefined}
                  className={`flex items-center gap-2 px-3.5 sm:px-4 h-12 text-[14.5px] font-semibold border-b-[3px] cursor-pointer whitespace-nowrap transition-colors ${
                    tab === t.key ? 'border-brand text-brand' : 'border-transparent text-text-tertiary hover:text-text-primary'
                  }`}
                >
                  <Icon className="size-4" aria-hidden="true" />{t.label}
                  {badge ? <span className={`text-[12px] min-w-5 px-1.5 rounded-full tabular-nums ${tab === t.key ? 'bg-brand text-text-on-accent' : 'bg-sunken text-text-secondary'}`}>{badge}</span> : null}
                </button>
              );
            })}
          </nav>
        </div>
        {tab === 'topics' && (
          <div className="border-t border-border-default bg-surface/60">
            <div className={`${WRAP} py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar`}>
              {isEconomySubject() && (
                <>
                  <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-tertiary mr-1 flex-shrink-0 hidden md:inline">Source</span>
                  <Chip active={!source} onClick={() => setSource('')}>All</Chip>
                  {Object.keys(counts.bySource).map((s) => (
                    <Chip key={s} active={source === s} onClick={() => setSource(s)}>{SOURCE_LABEL[s]}</Chip>
                  ))}
                  <span className="w-px h-6 bg-border-default mx-1.5 flex-shrink-0" />
                </>
              )}
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-tertiary mr-1 flex-shrink-0 hidden md:inline">Show</span>
              <Chip active={show === 'todo'} onClick={() => setShow(show === 'todo' ? 'all' : 'todo')}>Not read</Chip>
              {counts.due > 0 && <Chip active={show === 'due'} onClick={() => setShow(show === 'due' ? 'all' : 'due')}>Due</Chip>}
              <Chip active={show === 'pyq'} onClick={() => setShow(show === 'pyq' ? 'all' : 'pyq')}>Has PYQs</Chip>
              <span className="w-px h-6 bg-border-default mx-1.5 flex-shrink-0" />
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-tertiary mr-1 flex-shrink-0 hidden md:inline">View</span>
              <Chip active={outline} onClick={() => updatePrefs({ outline: !outline })} title="Show titles only; tap a topic to open it">Outline</Chip>
              <Chip active={!prefs.plain} onClick={() => updatePrefs({ plain: !prefs.plain })} title="Show the PDF's highlights">Highlights</Chip>
              <span className="w-px h-6 bg-border-default mx-1.5 flex-shrink-0" />
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-tertiary mr-1 flex-shrink-0 hidden md:inline">Text</span>
              <div className="flex h-9 rounded-full border border-border-default bg-surface overflow-hidden flex-shrink-0" role="group" aria-label="Text size">
                {[['sm', 'text-[12px]'], ['md', 'text-[14px]'], ['lg', 'text-[16.5px]']].map(([k, cls]) => (
                  <button
                    key={k}
                    onClick={() => updatePrefs({ size: k })}
                    aria-pressed={prefs.size === k}
                    aria-label={`Text size ${k === 'sm' ? 'small' : k === 'md' ? 'medium' : 'large'}`}
                    className={cn('w-10 font-semibold cursor-pointer transition-colors', cls, prefs.size === k ? 'bg-brand text-text-on-accent' : 'text-text-secondary hover:text-text-primary')}
                  >A</button>
                ))}
              </div>
              <Chip active={!prefs.sans} onClick={() => updatePrefs({ sans: !prefs.sans })} title="Read the notes in a book-style serif font">Serif</Chip>
            </div>
          </div>
        )}
      </div>

      <div className={`${WRAP} sm:pl-10 lg:pl-12 py-6 pb-24`} style={readingVars(prefs)}>
        {data.theme.description && tab === 'topics' && <p className="text-[16px] leading-7 text-text-secondary mb-5 max-w-4xl">{data.theme.description}</p>}

        {tab === 'topics' && (
          <div className="space-y-5">
            {data.pyqMix?.length > 0 && !source && show === 'all' && <PyqHeatmap mix={data.pyqMix} order={sectionOrder} onOpenTopic={scrollToTopic} />}
            {visible.length === 0 && <p className="text-[15px] text-text-tertiary text-center py-12">Nothing matches these filters.</p>}
            {visible.length > 0 && (source || show !== 'all') && <p className="text-[14px] text-text-tertiary">{visible.length} of {topics.length} topics</p>}
            {visible.map((t, i) => (
              <div key={t._id} className="space-y-5">
                {(i === 0 || groupOf(visible[i - 1]) !== groupOf(t)) && (
                  <SourceDivider
                    source={groupOf(t)}
                    total={counts.bySource[groupOf(t)]?.total || 0}
                    done={counts.bySource[groupOf(t)]?.done || 0}
                    first={i === 0}
                  />
                )}
              <TopicCard
                topic={t}
                showSource={false}
                progress={progress[t._id]}
                open={isOpen(t._id)}
                collapsible={outline}
                onToggleOpen={() => toggleOpen(t._id)}
                plain={prefs.plain}
                bookmarked={bookmarks.isBookmarked(emRef(t._id))}
                onBookmark={() => bookmarks.toggle(emRef(t._id))}
                onStatus={(s) => updateStatus(t._id, s)}
                onNote={(quote = '') => setNoteFor({ topic: t, quote })}
                onOpenPage={() => setPageFor(t)}
              />
              </div>
            ))}
          </div>
        )}

        {tab === 'pyqs' && <PyqsTab themeKey={themeKey} topics={topics} onOpenTopic={scrollToTopic} />}

        {tab === 'progress' && (
          <ProgressTab
            topics={topics}
            progress={progress}
            counts={counts}
            bookmarked={bookmarked}
            onOpenTopic={scrollToTopic}
            onRevise={(list) => setDeck(list)}
          />
        )}

        {tab === 'notes' && (
          <NotesTab
            key={notesVersion}
            topics={topics}
            onOpenTopic={scrollToTopic}
            onNew={() => setTab('topics')}
          />
        )}

        {tab === 'bookmarks' && (
          <div className="space-y-5">
            {bookmarked.length === 0 && (
              <EmptyState icon={Star} text="Tap ☆ on any topic to keep it here for quick revision." />
            )}
            {bookmarked.length > 0 && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-[15px] text-text-secondary">{bookmarked.length} bookmarked topic{bookmarked.length > 1 ? 's' : ''}</p>
                <button onClick={() => setDeck(bookmarked)} className={PRIMARY_BTN}><RotateCcw className="size-4" />Revise as flashcards</button>
              </div>
            )}
            {bookmarked.map((t) => (
              <TopicCard
                key={t._id}
                topic={t}
                progress={progress[t._id]}
                open
                plain={prefs.plain}
                bookmarked
                onBookmark={() => bookmarks.toggle(emRef(t._id))}
                onStatus={(s) => updateStatus(t._id, s)}
                onNote={(quote = '') => setNoteFor({ topic: t, quote })}
                onOpenPage={() => setPageFor(t)}
              />
            ))}
          </div>
        )}
      </div>

      {noteFor && (
        <NoteModal
          studyRef={emRef(noteFor.topic._id)}
          title={noteFor.topic.title}
          quote={noteFor.quote}
          quoteFrom={noteFor.quote ? 'Master File' : ''}
          onClose={() => setNoteFor(null)}
          onSaved={() => { showFlash('Saved to My Notes'); setNotesVersion((v) => v + 1); }}
        />
      )}
      {pageFor && <SourcePageModal pages={pageFor.pages} title={pageFor.title} onClose={() => setPageFor(null)} />}
      {deck && (
        <RevisionDeck
          style={readingVars(prefs)}
          topics={deck}
          progress={progress}
          plain={prefs.plain}
          onStatus={updateStatus}
          onClose={() => setDeck(null)}
        />
      )}
      <Sheet open={tocOpen} onOpenChange={setTocOpen}>
        <SheetContent className="w-[min(92vw,400px)]" onOpenAutoFocus={(e) => e.preventDefault()}>
          <div className="border-b border-border-default px-5 py-4 pr-12">
            <SheetTitle className="font-display text-[19px]">{data.theme.title}</SheetTitle>
            <SheetDescription className="text-[13.5px] mt-0.5">{topics.length} topics · {done} read</SheetDescription>
          </div>
          <div className="flex-1 overflow-y-auto [scrollbar-width:thin] pb-6">
            {(isEconomySubject() ? SOURCE_ORDER.filter((src) => counts.bySource[src]) : [...new Set(ordered.map(groupOf))]).map((src) => (
              <section key={src}>
                <p className="sticky top-0 z-10 bg-surface/95 backdrop-blur px-5 pt-4 pb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">
                  {groupLabel(src)} · {counts.bySource[src].done}/{counts.bySource[src].total}
                </p>
                <ul>
                  {ordered.filter((t) => groupOf(t) === src).map((t) => {
                    const st = progress[t._id]?.status;
                    return (
                      <li key={t._id}>
                        <button
                          onClick={() => { setTocOpen(false); setTimeout(() => scrollToTopic(t._id), 220); }}
                          className="w-full min-h-[44px] flex items-start gap-3 px-5 py-2.5 text-left hover:bg-surface-raised cursor-pointer"
                        >
                          <span className={cn(
                            'mt-0.5 grid size-6 shrink-0 place-items-center rounded-md text-[11.5px] font-semibold tabular-nums',
                            st === 'mastered' ? 'bg-status-success-bg text-status-success-text' : st ? 'bg-accent-soft-bg text-brand' : 'bg-sunken text-text-tertiary',
                          )}>
                            {st ? <Check className="size-3.5" /> : (t.number ?? '•')}
                          </span>
                          <span className="min-w-0 flex-1 text-[14.5px] leading-snug text-text-primary">{topicTitle(t)}</span>
                          {t.pyqCount > 0 && <span className="mt-0.5 text-[11.5px] font-bold px-1.5 rounded bg-indigo-900 text-white dark:bg-indigo-500/30 dark:text-indigo-100">{t.pyqCount} PYQ</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      {(flash || bookmarks.error) && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] bg-ink-900 text-paper-0 text-[14px] font-semibold px-5 py-2.5 rounded-full shadow-lg">
          {flash || bookmarks.error}
        </div>
      )}
    </div>
  );
}

// ============================================================================ topic card

function SourceDivider({ source, total, done, first }) {
  return (
    <div className={cn('flex items-center gap-3', !first && 'pt-6')}>
      <span className="text-[13px] font-semibold uppercase tracking-[0.16em] text-brand whitespace-nowrap">{groupLabel(source)}</span>
      <span className="h-px flex-1 bg-border-default" />
      <span className="text-[13px] font-medium text-text-tertiary tabular-nums whitespace-nowrap">{done}/{total} read</span>
    </div>
  );
}

// **bold** in the peripheral knowledge lines (Word-file subjects keep it)
const BoldText = ({ text }) => text.split(/\*\*([^*]+)\*\*/).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold">{part}</strong> : part));

// Tags that are only years (Geography) share one chip: "Asked in 1999, 2002, 2015".
const askedIn = (tags) => (tags.length > 1 && tags.every((x) => /^\d{4}$/.test(x)) ? [[...tags].sort().join(', ')] : tags);

function TopicCard({ topic: t, progress: p, showSource = true, open = true, collapsible = false, onToggleOpen, plain, bookmarked, onBookmark, onStatus, onNote, onOpenPage }) {
  const status = p?.status || null;
  const due = isDue(p);
  // "Mains angle" lines are no longer shown — older drafts still have them.
  const additionalFactLines = (t.additionalFacts || '').split('\n').filter((l) => l.trim() && !/^\s*mains angle\s*:/i.test(l));
  const researchLines = (t.research || '').split('\n').filter((l) => l.trim() && !/^\s*mains angle\s*:/i.test(l));
  const maps = (t.images || []).filter((im) => im.part === 'peripheral');
  const noteImages = (t.images || []).filter((im) => im.part !== 'peripheral');
  const hasExtras = t.facts?.length > 0 || additionalFactLines.length > 0 || researchLines.length > 0 || maps.length > 0;
  // the explanation can be switched off in Admin → Master File Data → Show / hide
  const hasNotes = t.blocks.length > 0 || noteImages.length > 0 || t.pages?.length > 0;
  const hasPyqs = t.pyqCount > 0;
  const [pyqsOpen, setPyqsOpen] = useState(false);
  const closePyqs = useCallback(() => setPyqsOpen(false), []);

  // Read / Revised / Mastered, Note, original page — a footer row, or (wide screens, topics
  // without add-ons) a side panel so the empty half of the card is put to use.
  const actions = (side) => (
    <>
            <div className={cn('flex rounded-lg border border-border-default overflow-hidden bg-surface', side && 'w-full')} role="group" aria-label="Progress">
              {['read', 'revised', 'mastered'].map((s) => (
                <button
                  key={s}
                  onClick={() => onStatus(status === s ? null : s)}
                  aria-pressed={status === s}
                  className={cn(
                    side && 'flex-1 justify-center', 'h-10 px-3 sm:px-3.5 text-[13.5px] font-semibold cursor-pointer transition-colors border-r last:border-r-0 border-border-default inline-flex items-center gap-1.5',
                    status === s ? STATUS[s].cls : 'text-text-tertiary hover:text-text-primary hover:bg-surface-raised',
                  )}
                >
                  {status === s && <Check className="size-3.5" />}{STATUS[s].label}
                </button>
              ))}
            </div>
            <button onClick={() => onNote('')} className={cn('inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-border-default bg-surface text-[13.5px] font-semibold text-text-secondary hover:text-text-primary hover:border-brand/50 cursor-pointer', side && 'w-full')}>
              <NotebookPen className="size-4" />Note
            </button>
            {t.pages?.length > 0 && (
              <button onClick={onOpenPage} className={cn('inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-border-default bg-surface text-[13.5px] font-semibold text-text-secondary hover:text-text-primary hover:border-brand/50 cursor-pointer', side && 'w-full')}>
                <FileText className="size-4" />Original page{t.pages.length > 1 ? 's' : ''} · p.{t.pages.join(', ')}
              </button>
            )}
            {p?.nextReviewAt && status !== 'mastered' && !due && (
              <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-medium text-text-tertiary', !side && 'ml-auto')}><Clock className="size-3.5" />Next revision {relDays(p.nextReviewAt)}</span>
            )}
    </>
  );

  const tagged = hasPyqs || t.pyqTags.length > 0;

  return (
    <article id={`em-topic-${t._id}`} className={cn('relative scroll-mt-40 rounded-2xl border border-teal-900/10 bg-surface shadow-[0_1px_2px_rgba(15,60,55,0.05)] transition-shadow hover:shadow-[0_6px_24px_-12px_rgba(15,90,80,0.3)] dark:border-teal-300/10')}>
      <span aria-hidden className={cn('pointer-events-none absolute inset-y-0 left-0 w-1 rounded-l-2xl bg-gradient-to-b', tagged ? 'from-indigo-500 to-indigo-700' : 'from-teal-500 to-teal-700')} />
      {hasPyqs && <PyqEdgeTab count={t.pyqCount} onClick={() => setPyqsOpen(true)} />}
      {pyqsOpen && <TopicPyqsModal topicId={t._id} count={t.pyqCount} title={t.title} onClose={closePyqs} />}
      <header
        className={cn('flex items-start gap-3 sm:gap-4 px-4 sm:px-6 pt-5', open ? 'pb-3' : 'pb-5', collapsible && 'cursor-pointer')}
        onClick={collapsible ? onToggleOpen : undefined}
      >
        <span className={cn(
          'grid size-9 place-items-center rounded-lg font-display text-[15px] font-semibold tabular-nums flex-shrink-0',
          status === 'mastered' ? 'bg-status-success-bg text-status-success-text' : 'bg-teal-50 text-teal-800 ring-1 ring-teal-700/10 dark:bg-teal-950/50 dark:text-teal-200 dark:ring-teal-300/15',
        )}>
          {status ? <Check className="size-4" /> : (t.number ?? '•')}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[19px] sm:text-[21px] font-semibold text-text-primary leading-snug tracking-[-0.01em]">{topicTitle(t)}</h3>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {showSource && srcLabel(t) && <span className="text-[12px] font-semibold uppercase tracking-[0.1em] px-2 py-0.5 rounded-md bg-sunken text-text-tertiary">{srcLabel(t)}</span>}
            {t.answer && <span className="text-[12.5px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-900 ring-1 ring-teal-700/15 dark:bg-teal-950/50 dark:text-teal-100 dark:ring-teal-300/15" title="The answer to this test question">Answer ({t.answer})</span>}
            {askedIn(t.pyqTags).map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 text-[12.5px] font-bold px-2.5 py-0.5 rounded-md bg-amber-300 text-indigo-950"><Target className="size-3.5" />Asked in {tag}</span>
            ))}
            {hasPyqs && (
              <button type="button" onClick={(e) => { e.stopPropagation(); setPyqsOpen(true); }} className="text-[12.5px] font-bold px-2.5 py-0.5 rounded-md bg-indigo-900 text-white hover:bg-indigo-700 cursor-pointer dark:bg-indigo-500/30 dark:text-indigo-100">
                {t.pyqCount} PYQ{t.pyqCount > 1 ? 's' : ''} →
              </button>
            )}
            {hasPyqs && t.pyqTypes && ['conceptual', 'factual'].map((k) => t.pyqTypes[k] > 0 && (
              <span key={k} className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12.5px] font-medium text-text-secondary ring-1 ring-border-default">
                <i aria-hidden className={cn('size-2.5 rounded-[3px]', k === 'conceptual' ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-amber-600 dark:bg-amber-500')} />{t.pyqTypes[k]} {k}
              </span>
            ))}
            {status && <span className={`text-[12.5px] font-semibold px-2 py-0.5 rounded-md border ${STATUS[status].cls}`}>{STATUS[status].label}</span>}
            {due && <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text"><Clock className="size-3.5" />Revise today</span>}
          </div>
        </div>
        <div className="flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          <BookmarkButton compact active={bookmarked} onToggle={onBookmark} />
        </div>
        {collapsible && <ChevronDown className={cn('size-5 text-text-tertiary mt-1.5 transition-transform flex-shrink-0', open && 'rotate-180')} aria-hidden="true" />}
      </header>

      {open && (
        <>
          <div className={cn('px-4 sm:px-6 sm:pl-[4.75rem] pb-5 lg:grid lg:gap-6', hasExtras && !hasNotes ? 'lg:grid-cols-1' : hasExtras ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]' : 'lg:grid-cols-[minmax(0,1fr)_260px] xl:gap-12')}>
            {(hasNotes || !hasExtras) && <SelectionToNote onAdd={(text) => onNote(text)}>
              {hasNotes && <TopicBody blocks={t.blocks} images={noteImages} title={t.title} plain={plain} onOpenPage={t.pages?.length ? onOpenPage : undefined} pyqYears={t.pyqYears} onOpenPyqs={hasPyqs ? () => setPyqsOpen(true) : undefined} className={hasExtras ? "" : "max-w-[78ch]"} />}
              {!hasNotes && hasPyqs && <button type="button" onClick={() => setPyqsOpen(true)} className={PRIMARY_BTN}><Target className="size-4" />Try the {t.pyqCount} PYQ{t.pyqCount > 1 ? 's' : ''} on this topic</button>}
              <div className={hasExtras ? '' : 'max-w-[78ch]'}><KeyTerms blocks={t.blocks} /></div>
            </SelectionToNote>}

            {!hasExtras && (
              <aside className="hidden lg:flex flex-col gap-2 self-start rounded-xl border border-border-default bg-page/50 p-3.5">
                <p className="px-0.5 pb-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">Your progress</p>
                {actions(true)}
              </aside>
            )}

            {/* Value addition: below the notes on small screens; on wide ones it sits to the right */}
            {hasExtras && (
              <aside className="mt-5 lg:mt-0 self-start space-y-3">
                {t.facts?.length > 0 && (
                  <section className="relative overflow-hidden rounded-xl border border-teal-900/15 bg-teal-50/50 px-5 py-4 sm:px-6 dark:border-teal-300/15 dark:bg-teal-950/25">
                    <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-600 via-teal-500 to-emerald-400" />
                    <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-teal-800 dark:text-teal-300 mb-3">
                      <span className="grid size-6 place-items-center rounded-md bg-teal-100 text-teal-800 ring-1 ring-teal-700/15 dark:bg-teal-900/50 dark:text-teal-200"><Lightbulb className="size-3.5" /></span>
                      Conceptual depth
                    </p>
                    <ul className="space-y-2.5 text-[length:calc(var(--em-fs,17px)-1.5px)] [font-family:var(--em-font,inherit)] text-text-primary/85 leading-[1.7]">
                      {t.facts.map((f, i) => (
                        <li key={i} className="flex gap-3"><span aria-hidden className="mt-[0.75em] size-[5px] rounded-full bg-teal-600/70 flex-shrink-0" /><span>{fixText(f)}</span></li>
                      ))}
                    </ul>
                  </section>
                )}
                {additionalFactLines.length > 0 && (
                  <section className="rounded-xl border border-sky-300/60 bg-gradient-to-br from-sky-50 to-cyan-50/50 px-5 py-4 sm:px-6 dark:border-sky-800/50 dark:from-sky-950/30 dark:to-cyan-950/20">
                    <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-sky-800 dark:text-sky-300 mb-3">
                      <span className="grid size-6 place-items-center rounded-md bg-sky-100 text-sky-800 ring-1 ring-sky-700/15 dark:bg-sky-900/50 dark:text-sky-200"><Info className="size-3.5" /></span>
                      Additional facts
                    </p>
                    <div className="space-y-2.5 text-[length:calc(var(--em-fs,17px)-1.5px)] [font-family:var(--em-font,inherit)] text-sky-950/85 leading-[1.7] dark:text-sky-50/85">
                      {additionalFactLines.map((line, i) => {
                        const m = fixText(line).match(/^(.{2,40}?):\s+(.*)$/);
                        return m ? (
                          <p key={i}>
                            <span className="inline-block mr-1.5 font-sans text-[11.5px] font-semibold uppercase tracking-wide px-1.5 py-px rounded bg-sky-200/60 text-sky-900 dark:bg-sky-300/15 dark:text-sky-200 align-[2px]">{m[1]}</span>
                            <BoldText text={m[2]} />
                          </p>
                        ) : <p key={i}><BoldText text={fixText(line)} /></p>;
                      })}
                    </div>
                  </section>
                )}
                {(researchLines.length > 0 || maps.length > 0) && (
                  <section className="rounded-xl border border-amber-300/50 bg-gradient-to-br from-amber-50 to-orange-50/60 px-5 py-4 sm:px-6 dark:border-amber-800/50 dark:from-amber-950/30 dark:to-orange-950/20">
                    <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300 mb-3">
                      <span className="grid size-6 place-items-center rounded-md bg-amber-100 text-amber-800 ring-1 ring-amber-700/15 dark:bg-amber-900/50 dark:text-amber-200"><Newspaper className="size-3.5" /></span>
                      Peripheral knowledge
                    </p>
                    <div className="space-y-2.5 text-[length:calc(var(--em-fs,17px)-1.5px)] [font-family:var(--em-font,inherit)] text-amber-950/85 leading-[1.7] dark:text-amber-50/85">
                      {researchLines.map((line, i) => {
                        const m = fixText(line).match(/^(.{2,40}?):\s+(.*)$/);
                        return m ? (
                          <p key={i}>
                            <span className="inline-block mr-1.5 font-sans text-[11.5px] font-semibold uppercase tracking-wide px-1.5 py-px rounded bg-amber-200/60 text-amber-900 dark:bg-amber-300/15 dark:text-amber-200 align-[2px]">{m[1]}</span>
                            <BoldText text={m[2]} />
                          </p>
                        ) : <p key={i}><BoldText text={fixText(line)} /></p>;
                      })}
                    </div>
                    {maps.map((im) => (
                      <div key={im.key}>
                        <TopicImage img={im} />
                        {im.caption && <p className="-mt-2 text-[13px] text-amber-900/70 dark:text-amber-100/70">{im.caption}</p>}
                      </div>
                    ))}
                  </section>
                )}
                {t.extrasStatus === 'draft' && <p className="px-1 text-[13px] font-semibold text-status-warning-text">Admin preview — these add-ons are still a draft.</p>}
              </aside>
            )}
          </div>

          <footer className={cn('flex flex-wrap items-center gap-2 px-4 sm:pl-[4.75rem] sm:pr-6 py-3.5 border-t border-border-default bg-page/40 rounded-b-2xl', !hasExtras && 'lg:hidden')}>
            {actions(false)}
          </footer>
        </>
      )}
    </article>
  );
}

// ============================================================================ PYQs

function PyqsTab({ themeKey, topics, onOpenTopic }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(null);            // { subject, topic }
  const [summaryId, setSummaryId] = useState(null);

  useEffect(() => { getThemePyqs(themeKey).then(setData).catch((e) => setError(e.message)); }, [themeKey]);

  if (run && summaryId) {
    return (
      <QuizSummary
        attemptId={summaryId}
        onRetake={() => setSummaryId(null)}
        onBackToList={() => { setSummaryId(null); setRun(null); }}
      />
    );
  }
  if (run) {
    return (
      <QuizRunner
        subject={run.subject}
        config={{ mode: 'topic', topic: run.topic }}
        onExit={() => setRun(null)}
        onFinished={(id) => setSummaryId(id)}
      />
    );
  }
  if (error) return <p className="text-sm text-status-danger-text">{error}</p>;
  if (!data) return <div className="py-16 flex justify-center"><LoadingSpinner /></div>;

  const withPyqs = topics.filter((t) => t.pyqCount > 0);

  return (
    <div className="space-y-8">
      {withPyqs.length > 0 && (
        <section>
          <h2 className="font-display text-[22px] font-semibold text-text-primary mb-1">PYQs by topic</h2>
          <p className="text-[15px] text-text-secondary mb-3">Open a topic to read its notes and try the PYQs asked on it.</p>
          <div className={`${CARD} divide-y divide-border-default overflow-hidden`}>
            {withPyqs.map((t) => (
              <button key={t._id} onClick={() => onOpenTopic(t._id)} className="w-full text-left px-4 sm:px-5 py-3.5 min-h-[52px] hover:bg-surface-raised cursor-pointer flex items-center justify-between gap-3">
                <span className="text-[15.5px] text-text-primary font-semibold min-w-0">{t.title} <span className="ml-1 text-[12px] font-semibold uppercase tracking-wide text-text-tertiary">{srcLabel(t)}</span></span>
                <span className="text-[14px] font-semibold text-brand whitespace-nowrap">{t.pyqCount} PYQ{t.pyqCount > 1 ? 's' : ''} →</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-display text-[22px] font-semibold text-text-primary mb-3">Practise PYQs</h2>
        {data.linked?.topics?.length ? (
          <div className="grid sm:grid-cols-2 gap-2">
            {data.linked.topics.map((t) => (
              <button
                key={t.topic}
                onClick={() => setRun({ subject: data.linked.subject, topic: t.topic })}
                className={`text-left ${CARD} px-5 py-4 hover:border-brand/50 cursor-pointer flex items-center justify-between gap-3`}
              >
                <span className="text-[15.5px] font-semibold text-text-primary">{t.topic}</span>
                <span className="text-[14px] font-semibold text-brand whitespace-nowrap">{t.count} Qs →</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[15px] text-text-tertiary bg-surface border border-dashed border-border-default rounded-2xl px-5 py-8 text-center">
            {withPyqs.length ? 'A timed practice set for this theme is coming soon — try the PYQs by topic above.' : 'Theme-wise MCQ practice for this theme is coming soon.'}
          </p>
        )}
      </section>

      <section>
        <h2 className="font-display text-[22px] font-semibold text-text-primary mb-1">Asked in exams</h2>
        <p className="text-[15px] text-text-secondary mb-3">Topics the Master File marks with the paper they came from.</p>
        {data.tagged.length === 0 && <p className="text-[15px] text-text-tertiary">None in this theme.</p>}
        <div className={`${CARD} divide-y divide-border-default overflow-hidden`}>
          {data.tagged.map((t) => (
            <button key={t._id} onClick={() => onOpenTopic(t._id)} className="w-full text-left px-4 sm:px-5 py-3.5 min-h-[52px] hover:bg-surface-raised cursor-pointer flex items-center justify-between gap-3">
              <span className="text-[15.5px] text-text-primary font-semibold min-w-0">{t.title}</span>
              <span className="flex flex-wrap justify-end gap-1 flex-shrink-0">
                {t.pyqTags.map((tag) => <span key={tag} className="text-[12.5px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">{tag}</span>)}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

// ============================================================================ progress

const ProgressStat = ({ n, label, cls }) => (
  <div className={`${CARD} px-5 py-4`}>
    <p className={`text-[30px] font-semibold tabular-nums leading-none ${cls}`}>{n}</p>
    <p className="mt-2 text-[14px] font-medium text-text-tertiary">{label}</p>
  </div>
);

function ProgressTab({ topics, progress, counts, bookmarked, onOpenTopic, onRevise }) {
  const total = topics.length;
  const done = counts.read + counts.revised + counts.mastered;
  const due = topics.filter((t) => isDue(progress[t._id]));
  const readNotMastered = topics.filter((t) => progress[t._id] && progress[t._id].status !== 'mastered');
  const upcoming = topics
    .filter((t) => progress[t._id]?.nextReviewAt && !isDue(progress[t._id]) && progress[t._id].status !== 'mastered')
    .sort((a, b) => new Date(progress[a._id].nextReviewAt) - new Date(progress[b._id].nextReviewAt))
    .slice(0, 8);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <ProgressStat n={total - done} label="Not started" cls="text-text-primary" />
        <ProgressStat n={counts.read} label="Read once" cls="text-status-info-text" />
        <ProgressStat n={counts.revised} label="Revised" cls="text-status-warning-text" />
        <ProgressStat n={counts.mastered} label="Mastered" cls="text-status-success-text" />
      </div>

      {isEconomySubject() && <section className={`${CARD} p-5 sm:p-6 space-y-4`}>
        <h2 className="font-display text-[20px] font-semibold text-text-primary">By source</h2>
        {Object.entries(counts.bySource).map(([s, v]) => (
          <div key={s} className="flex items-center gap-3">
            <span className="w-20 text-[14px] font-semibold text-text-secondary">{SOURCE_LABEL[s]}</span>
            <ProgressBar className="h-2.5 flex-1" total={v.total} parts={[[v.done, 'bg-brand']]} />
            <span className="w-20 text-right text-[14px] font-semibold text-text-tertiary tabular-nums">{v.done}/{v.total}</span>
          </div>
        ))}
      </section>}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[20px] font-semibold text-text-primary">Due for revision · {due.length}</h2>
          {due.length > 0 && <button onClick={() => onRevise(due)} className={PRIMARY_BTN}><RotateCcw className="size-4" />Start revision</button>}
        </div>
        {due.length === 0 ? (
          <p className="text-[15px] text-text-tertiary">Nothing due. Topics you mark Read come back after 1, 3, 7 and 21 days.</p>
        ) : (
          <TopicList topics={due} onOpenTopic={onOpenTopic} />
        )}
      </section>

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-[20px] font-semibold text-text-primary">Coming up</h2>
          <TopicList topics={upcoming} onOpenTopic={onOpenTopic} right={(t) => relDays(progress[t._id].nextReviewAt)} />
        </section>
      )}

      <section className="flex flex-wrap gap-2">
        {readNotMastered.length > 0 && (
          <button onClick={() => onRevise(readNotMastered)} className={OUTLINE_BTN}>Quick-revise everything read ({readNotMastered.length})</button>
        )}
        {bookmarked.length > 0 && (
          <button onClick={() => onRevise(bookmarked)} className={OUTLINE_BTN}>Revise bookmarks ({bookmarked.length})</button>
        )}
      </section>
    </div>
  );
}

const TopicList = ({ topics, onOpenTopic, right }) => (
  <div className={`${CARD} divide-y divide-border-default overflow-hidden`}>
    {topics.map((t) => (
      <button key={t._id} onClick={() => onOpenTopic(t._id)} className="w-full text-left px-4 sm:px-5 py-3 min-h-[48px] hover:bg-surface-raised cursor-pointer flex items-center justify-between gap-3">
        <span className="text-[15px] text-text-primary min-w-0 truncate">{t.number != null ? `${t.number}. ` : ''}{t.title}</span>
        <span className="text-[13px] font-medium text-text-tertiary whitespace-nowrap">{right ? right(t) : srcLabel(t)}</span>
      </button>
    ))}
  </div>
);

// ============================================================================ notes

function NotesTab({ topics, onOpenTopic, onNew }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const byId = useMemo(() => new Map(topics.map((t) => [String(t._id), t])), [topics]);

  useEffect(() => {
    listItems({ section: 'economy_master', kind: 'note', limit: 200 })
      .then((d) => setItems(d.items.filter((n) => byId.has(String(n.ref?.economyTopic)))))
      .catch((e) => setError(e.message));
  }, [byId]);

  const remove = async (item) => {
    if (!window.confirm('Delete this note?')) return;
    try {
      await deleteItem(item._id);
      setItems((list) => list.filter((n) => n._id !== item._id));
    } catch (e) {
      setError(e.message);
    }
  };

  if (error) return <p className="text-sm text-status-danger-text">{error}</p>;
  if (!items) return <div className="py-16 flex justify-center"><LoadingSpinner /></div>;
  if (!items.length) {
    return (
      <EmptyState icon={NotebookPen} text="No notes in this chapter yet. Select any text in a topic, or tap Note, to add one — every note also shows up in My Notes.">
        <button onClick={onNew} className={OUTLINE_BTN}>Go to topics <ArrowRight className="size-4" /></button>
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      {items.map((n) => {
        const t = byId.get(String(n.ref.economyTopic));
        return (
          <article key={n._id} className={`${CARD} p-5 space-y-3`}>
            <div className="flex items-start justify-between gap-3">
              <button onClick={() => onOpenTopic(t._id)} className="text-left font-display text-[18px] font-semibold text-text-primary hover:text-brand cursor-pointer">{t.title}</button>
              <button onClick={() => remove(n)} className="h-9 px-3 rounded-lg text-[13px] font-semibold text-text-tertiary hover:text-status-danger-text hover:bg-status-danger-bg cursor-pointer">Delete</button>
            </div>
            {n.quote && <blockquote className="text-[15px] leading-relaxed text-text-secondary border-l-[3px] border-brand pl-4"><QuoteText text={n.quote} /></blockquote>}
            {n.body && <p className="text-[15.5px] leading-relaxed text-text-primary whitespace-pre-line">{n.body}</p>}
          </article>
        );
      })}
    </div>
  );
}

// ============================================================================ revision deck

// Flashcards: the title first, notes on tap, then Again / Got it / Mastered — which feeds
// the same 1-3-7-21 day ladder as the buttons on the cards.
function RevisionDeck({ topics, progress, plain, onStatus, onClose, style }) {
  const [list] = useState(topics);
  const [i, setI] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tally, setTally] = useState({ again: 0, got: 0, mastered: 0 });
  const t = list[i];
  const finished = i >= list.length;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === ' ' && !finished) { e.preventDefault(); setRevealed(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, finished]);

  const answer = async (kind) => {
    setBusy(true);
    const status = kind === 'again' ? 'read' : kind === 'got' ? 'revised' : 'mastered';
    await onStatus(t._id, status);
    setTally((x) => ({ ...x, [kind]: x[kind] + 1 }));
    setBusy(false);
    setRevealed(false);
    setI((n) => n + 1);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-page flex flex-col" style={style}>
      <div className="border-b border-border-default">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={onClose} className="h-10 px-3 rounded-lg text-[14px] font-semibold text-text-secondary hover:text-text-primary hover:bg-sunken cursor-pointer">✕ Close</button>
          <div className="flex-1"><ProgressBar total={list.length} parts={[[Math.min(i, list.length), 'bg-brand']]} /></div>
          <span className="text-[14px] font-semibold text-text-tertiary tabular-nums">{Math.min(i + 1, list.length)}/{list.length}</span>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-8">
          {finished ? (
            <div className="text-center py-16 space-y-3">
              <p className="font-display text-2xl font-semibold text-text-primary">Revision done</p>
              <p className="text-[16px] text-text-secondary">{tally.got} got it · {tally.mastered} mastered · {tally.again} to see again tomorrow</p>
              <button onClick={onClose} className="mt-2 text-sm font-bold px-4 py-2 rounded-xl bg-brand text-text-on-accent cursor-pointer">Back to the theme</button>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">{srcLabel(t)}{progress[t._id]?.status ? `${srcLabel(t) ? ' · ' : ''}${STATUS[progress[t._id].status].label}` : ''}</p>
                <h2 className="font-display text-[28px] sm:text-[32px] leading-tight font-semibold text-text-primary mt-1">{topicTitle(t)}</h2>
                {!revealed && <p className="text-[16px] text-text-secondary mt-3">Recall what you know about this topic, then reveal the notes.</p>}
              </div>
              {revealed ? (
                <div className={`${CARD} p-5 sm:p-6`}>
                  {(() => {
                    const noteImgs = (t.images || []).filter((im) => im.part !== 'peripheral');
                    const maps = (t.images || []).filter((im) => im.part === 'peripheral');
                    const afLines = (t.additionalFacts || '').split('\n').filter((l) => l.trim() && !/^\s*mains angle\s*:/i.test(l));
                    const rLines = (t.research || '').split('\n').filter((l) => l.trim() && !/^\s*mains angle\s*:/i.test(l));
                    return (
                      <>
                        {(t.blocks.length > 0 || noteImgs.length > 0) && <TopicBody blocks={t.blocks} images={noteImgs} title={t.title} plain={plain} />}
                        {(t.facts?.length > 0 || afLines.length > 0 || rLines.length > 0 || maps.length > 0) && (
                          <div className="mt-4 space-y-3">
                            {(t.facts?.length > 0 || afLines.length > 0 || rLines.length > 0) && (
                              <ul className="space-y-2.5 text-[length:var(--em-fs,17px)] [font-family:var(--em-font,inherit)] leading-[1.7] text-text-primary/85">
                                {[...(t.facts || []), ...afLines, ...rLines].map((l, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-[0.75em] size-[5px] rounded-full bg-amber-600/70 flex-shrink-0" /><span><BoldText text={fixText(l)} /></span></li>)}
                              </ul>
                            )}
                            {maps.map((im) => (
                              <div key={im.key}>
                                <TopicImage img={im} />
                                {im.caption && <p className="-mt-2 text-[13px] text-text-tertiary">{im.caption}</p>}
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              ) : (
                <button onClick={() => setRevealed(true)} className="w-full py-12 rounded-2xl border-2 border-dashed border-border-default text-[16px] font-semibold text-text-secondary hover:border-brand hover:text-brand cursor-pointer">
                  Show notes <span className="text-text-tertiary font-semibold">(space)</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {!finished && revealed && (
        <div className="border-t border-border-default bg-surface">
          <div className="max-w-3xl mx-auto px-4 py-3 grid grid-cols-3 gap-2">
            <button disabled={busy} onClick={() => answer('again')} className="h-12 rounded-xl text-[15px] font-semibold bg-status-danger-bg text-status-danger-text cursor-pointer disabled:opacity-50">Again</button>
            <button disabled={busy} onClick={() => answer('got')} className="h-12 rounded-xl text-[15px] font-semibold bg-status-warning-bg text-status-warning-text cursor-pointer disabled:opacity-50">Got it</button>
            <button disabled={busy} onClick={() => answer('mastered')} className="h-12 rounded-xl text-[15px] font-semibold bg-status-success-bg text-status-success-text cursor-pointer disabled:opacity-50">Mastered</button>
          </div>
        </div>
      )}
    </div>
  );
}
