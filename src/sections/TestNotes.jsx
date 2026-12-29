/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import MatchListsView from './quiz/MatchListsView';
import { getOverview, getChapter, searchNotes, getTopicPyqs, checkPyq, OTHER } from '../lib/testNotesApi';
import { PanelLeftOpen, Search as Search_Icon } from 'lucide-react';
import { Sheet, SheetContent, SheetTitle } from '../components/tdh/ui/sheet';
import { useMediaQuery, useStickyTopOffset } from '../components/tdh/reader/readerPrefs';

// ---------------------------------------------------------------------------
// Test Notes — the notes of every Prelims test, read chapter by chapter in syllabus order.
// Separate from the Master File. Each topic shows which test it came from, and the UPSC PYQs
// that test it (tap an option to check).
//   Left  : subject chips, search, chapter list (topics + PYQs per chapter) — a drawer on phones
//   Right : the open chapter — every test's topics under it, filter by test
// ---------------------------------------------------------------------------

const chip = (active) =>
  `px-3 py-1 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
    active ? 'bg-brand text-text-on-accent border-brand' : 'bg-surface text-text-secondary border-border-default hover:bg-surface-raised'
  }`;

// Last chapter opened, per subject, so students come back to where they were.
const lastKey = (subject) => `tn:chapter:${subject || '_'}`;
const recallChapter = (subject) => { try { return localStorage.getItem(lastKey(subject)); } catch { return null; } };
const rememberChapter = (subject, key) => { try { localStorage.setItem(lastKey(subject), key); } catch { /* storage blocked */ } };

export default function TestNotes() {
  const [subject, setSubject] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [chapterKey, setChapterKey] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const topOffset = useStickyTopOffset();

  useEffect(() => {
    setData(null);
    getOverview(subject).then((d) => {
      setData(d);
      setError('');
      // Open the remembered chapter, else the first one that has notes.
      const saved = recallChapter(d.subject);
      const pick = d.chapters.find((c) => c.key === saved && c.topics > 0) || d.chapters.find((c) => c.topics > 0);
      setChapterKey(pick ? pick.key : null);
    }).catch((e) => setError(e.message));
  }, [subject]);

  const open = (key) => {
    setChapterKey(key);
    rememberChapter(data?.subject, key);
    setDrawerOpen(false);
  };

  if (error) return <div className="max-w-5xl mx-auto p-6 text-sm text-status-danger-text">{error}</div>;
  if (!data) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;

  const current = data.chapters.find((c) => c.key === chapterKey);

  const sidebar = (inDrawer) => (
    <div className={inDrawer ? 'flex-1 overflow-y-auto [scrollbar-width:thin]' : ''}>
      <div className={`space-y-3 ${inDrawer ? 'px-4 pt-14 pb-3' : 'pb-3'}`}>
        {data.subjects.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {data.subjects.map((s) => (
              <button key={s} onClick={() => setSubject(s)} className={chip(s === data.subject)}>{s}</button>
            ))}
          </div>
        )}
        <Search subject={data.subject} currentKey={chapterKey} onOpen={open} />
        <p className="text-[11.5px] text-text-tertiary leading-relaxed">
          {data.sets.length} test{data.sets.length === 1 ? '' : 's'}: {data.sets.map((s) => s.title + (data.admin && !s.isPublished ? ' (draft)' : '')).join(', ')}
        </p>
      </div>
      <nav aria-label="Chapters" className={inDrawer ? 'px-2 pb-6' : ''}>
        <p className={`px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-tertiary ${inDrawer ? '' : '-mx-3'}`}>Chapters</p>
        <ul className={`space-y-0.5 ${inDrawer ? '' : '-mx-3'}`}>
          {data.chapters.map((c) => {
            const empty = c.topics === 0;
            const active = c.key === chapterKey;
            return (
              <li key={c.key || '_unplaced'}>
                <button
                  onClick={() => !empty && open(c.key)}
                  disabled={empty}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    empty ? 'cursor-default opacity-45'
                      : active ? 'bg-accent-soft-bg cursor-pointer'
                        : 'cursor-pointer hover:bg-sunken'
                  }`}
                >
                  {active && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-brand" />}
                  <span className={`mt-px grid size-6 shrink-0 place-items-center rounded-md text-[12px] font-bold tabular-nums ${
                    active ? 'bg-brand text-text-on-accent' : c.key === '' ? 'bg-status-warning-bg text-status-warning-text' : 'bg-sunken text-text-secondary'
                  }`}>
                    {c.number ?? (c.key === OTHER ? '★' : '?')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[14px] leading-snug ${active ? 'font-semibold text-brand' : 'font-medium text-text-primary'}`}>{c.title}</span>
                    <span className="mt-0.5 block text-[11.5px] text-text-tertiary">
                      {c.topics} topic{c.topics === 1 ? '' : 's'}
                      {c.pyqs > 0 && <span className="text-indigo-700 dark:text-indigo-300"> · {c.pyqs} PYQ{c.pyqs === 1 ? '' : 's'}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );

  return (
    <div style={{ '--tn-top': `${topOffset}px` }} className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 overflow-x-clip">
      <header className="mb-6">
        <p className="text-[11px] font-bold uppercase tracking-widest text-text-tertiary">Prelims</p>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold text-text-primary">Test Notes</h1>
        <p className="mt-1 text-[15px] text-text-secondary">
          The notes of every test, arranged by the syllabus, with the UPSC PYQs on each topic.
        </p>
      </header>

      {data.subjects.length === 0 ? (
        <div className="bg-surface border border-border-default rounded-2xl p-8 text-center text-sm text-text-secondary">
          No test notes yet. They appear here as tests are added.
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[320px_minmax(0,1fr)] xl:gap-12">
          {/* chapters — left sidebar on desktop */}
          {isDesktop && (
            <aside
              className="sticky max-h-[calc(100vh-var(--tn-top,0px)-2rem)] overflow-y-auto pr-2 [scrollbar-width:thin]"
              style={{ top: 'calc(var(--tn-top, 0px) + 1rem)' }}
            >
              {sidebar(false)}
            </aside>
          )}

          <main className="min-w-0">
            {/* phones & tablets: chapters open as a drawer */}
            {!isDesktop && (
              <>
                <button
                  onClick={() => setDrawerOpen(true)}
                  className="mb-5 flex w-full items-center gap-3 rounded-xl border border-border-default bg-surface px-4 py-3 text-left cursor-pointer hover:bg-surface-raised"
                >
                  <PanelLeftOpen className="size-4 shrink-0 text-text-tertiary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">Chapter</span>
                    <span className="block truncate text-[15px] font-semibold text-text-primary">{current ? current.title : 'Choose a chapter'}</span>
                  </span>
                  <span className="text-[12px] font-semibold text-brand">All chapters</span>
                </button>
                <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
                  <SheetContent side="left" aria-describedby={undefined}>
                    <SheetTitle className="sr-only">Chapters</SheetTitle>
                    {sidebar(true)}
                  </SheetContent>
                </Sheet>
              </>
            )}

            {chapterKey !== null ? (
              <ChapterView
                key={`${data.subject}-${chapterKey}`}
                subject={data.subject}
                sets={data.sets}
                chapters={data.chapters}
                chapterKey={chapterKey}
                onOpen={open}
              />
            ) : (
              <p className="rounded-xl border border-dashed border-border-default py-16 text-center text-sm text-text-tertiary">Pick a chapter to read its notes.</p>
            )}
          </main>
        </div>
      )}
    </div>
  );
}

function Search({ subject, currentKey, onOpen }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return undefined; }
    const t = setTimeout(() => searchNotes(subject, q.trim()).then((d) => setResults(d.results)).catch(() => setResults([])), 250);
    return () => clearTimeout(t);
  }, [q, subject]);

  const go = (r) => {
    if (r.chapter === currentKey) {
      // Already open — just scroll to the topic.
      document.getElementById(`tn-${r._id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      try { sessionStorage.setItem('tn_jump', r._id); } catch { /* storage blocked */ }
    }
    onOpen(r.chapter);
    setQ('');
  };

  return (
    <div className="relative">
      <Search_Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-tertiary" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search all test notes…"
        className="w-full bg-surface border border-border-default rounded-lg pl-9 pr-3 py-2 text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-brand"
      />
      {results && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1.5 bg-surface border border-border-default rounded-xl shadow-lg divide-y divide-border-default max-h-[60vh] overflow-y-auto">
          {results.length === 0 && <p className="px-4 py-3 text-sm text-text-tertiary">No matches.</p>}
          {results.map((r) => (
            <button key={r._id} onClick={() => go(r)} className="w-full text-left px-3.5 py-2.5 hover:bg-surface-raised cursor-pointer">
              <p className="text-[14px] font-semibold text-text-primary">{r.title}</p>
              <p className="text-[11.5px] font-semibold text-text-tertiary">{r.setTitle}</p>
              {r.snippet && <p className="text-[13px] text-text-secondary mt-0.5 line-clamp-2">{r.snippet}</p>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ChapterView({ subject, sets, chapters, chapterKey, onOpen }) {
  const [setId, setSetId] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    getChapter(chapterKey, { subject, set: setId }).then(setData).catch((e) => setError(e.message));
  }, [chapterKey, subject, setId]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [chapterKey]);

  // Search result → scroll to that topic once loaded.
  useEffect(() => {
    let jump = null;
    try { jump = sessionStorage.getItem('tn_jump'); sessionStorage.removeItem('tn_jump'); } catch { /* storage blocked */ }
    if (!jump || !data) return;
    requestAnimationFrame(() => document.getElementById(`tn-${jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [data]);

  const idx = chapters.findIndex((c) => c.key === chapterKey);
  const nav = (dir) => {
    for (let i = idx + dir; i >= 0 && i < chapters.length; i += dir) {
      if (chapters[i].topics > 0) return chapters[i];
    }
    return null;
  };
  const prev = nav(-1);
  const next = nav(1);
  const inChapter = new Set(chapters[idx]?.sets || []);
  const chapterSets = sets.filter((s) => inChapter.has(String(s._id)));

  return (
    <div className="min-w-0 pb-24 space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-display font-semibold text-text-primary leading-tight">
          {data?.chapter.number ? `${data.chapter.number}. ` : ''}{data?.chapter.title || chapters[idx]?.title}
        </h2>
        {data?.chapter.subtopics?.length > 0 && (
          <p className="mt-2 text-sm text-text-secondary leading-relaxed">{data.chapter.subtopics.join(' · ')}</p>
        )}
      </div>

      {chapterSets.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          <button onClick={() => setSetId('')} className={chip(!setId)}>All tests</button>
          {chapterSets.map((s) => (
            <button key={s._id} onClick={() => setSetId(String(s._id))} className={chip(setId === String(s._id))}>{s.title}</button>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-status-danger-text">{error}</p>}
      {!data && !error && <div className="py-16 flex justify-center"><LoadingSpinner /></div>}
      {data?.topics.length === 0 && <p className="text-sm text-text-tertiary">No topics here for this test.</p>}

      <div className="space-y-5">
        {data?.topics.map((t, i) => <TopicCard key={t._id} t={t} n={i + 1} />)}
      </div>

      {data && (
        <div className="flex justify-between gap-3 border-t border-border-default pt-5">
          {prev ? <button onClick={() => onOpen(prev.key)} className="text-left text-sm font-bold text-brand hover:underline cursor-pointer">← {prev.title}</button> : <span />}
          {next ? <button onClick={() => onOpen(next.key)} className="text-right text-sm font-bold text-brand hover:underline cursor-pointer">{next.title} →</button> : <span />}
        </div>
      )}
    </div>
  );
}

const DOT = ['●', '➢', '–'];

function TopicCard({ t, n }) {
  const [open, setOpen] = useState(false);
  return (
    <article id={`tn-${t._id}`} className="bg-surface border border-border-default rounded-2xl scroll-mt-24 overflow-hidden">
      <header className="flex items-start gap-3 px-5 sm:px-7 pt-5 sm:pt-6 pb-3 border-b border-border-default">
        <span className="w-8 h-8 flex-shrink-0 rounded-lg bg-brand/10 text-brand flex items-center justify-center text-sm font-extrabold tabular-nums">{n}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg sm:text-xl font-bold text-text-primary leading-snug">{t.title}</h2>
          <span className="inline-block mt-1.5 text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sunken text-text-tertiary">
            {t.setTitle} · #{t.number}
          </span>
        </div>
      </header>

      <ul className="px-5 sm:px-7 sm:pl-[4.5rem] py-4 sm:py-5 space-y-2.5 max-w-[46rem]">
        {t.blocks.map((b, i) => (
          <li
            key={i}
            className={`flex items-baseline gap-2.5 leading-[1.75] ${
              b.lvl === 0
                ? `text-[16.5px] sm:text-[17px] text-text-primary ${i > 0 ? 'pt-2' : ''}`
                : b.lvl === 1
                  ? 'pl-6 text-[16px] text-text-primary'
                  : 'pl-12 text-[15px] text-text-secondary'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-4 flex-shrink-0 text-center select-none ${
                b.lvl === 0 ? 'text-brand text-[0.7em]' : b.lvl === 1 ? 'text-brand/70 text-[0.9em]' : 'text-text-tertiary'
              }`}
            >{DOT[b.lvl] || '·'}</span>
            <span className="min-w-0">{b.text}</span>
          </li>
        ))}
      </ul>

      {t.pyqCount > 0 && (
        <div className="border-t border-indigo-100 dark:border-indigo-400/20 bg-indigo-50/60 dark:bg-indigo-500/5">
          <button
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="w-full flex items-center gap-2 px-5 sm:px-7 py-3 text-left cursor-pointer"
          >
            <span aria-hidden="true">🎯</span>
            <span className="text-[13px] font-extrabold uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
              UPSC PYQs on this topic
            </span>
            <span className="text-[12px] font-black px-1.5 rounded bg-amber-400 text-indigo-950 tabular-nums">{t.pyqCount}</span>
            <span className="ml-auto text-sm font-semibold text-indigo-900/70 dark:text-indigo-200/60">{open ? 'Hide' : 'Practice'}</span>
          </button>
          {open && <TopicPyqs topicId={t._id} />}
        </div>
      )}
    </article>
  );
}

function TopicPyqs({ topicId }) {
  const [pyqs, setPyqs] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getTopicPyqs(topicId).then((d) => setPyqs(d.pyqs)).catch((e) => setError(e.message));
  }, [topicId]);
  return (
    <div className="px-3 sm:px-7 pb-5 space-y-4">
      {error && <p className="text-xs text-status-danger-text">{error}</p>}
      {!pyqs && !error && <div className="py-6 flex justify-center"><LoadingSpinner /></div>}
      {pyqs?.map((q, i) => <PyqCard key={q._id} q={q} n={i + 1} total={pyqs.length} />)}
    </div>
  );
}

function PyqCard({ q, n, total }) {
  const [picked, setPicked] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async (key) => {
    if (result || busy) return;
    setPicked(key);
    setBusy(true);
    setError('');
    try {
      setResult(await checkPyq(q._id, key));
    } catch (e) {
      setError(e.message);
      setPicked(null);
    } finally {
      setBusy(false);
    }
  };

  const optionCls = (key) => {
    if (!result) {
      return picked === key
        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15'
        : 'border-border-default hover:border-indigo-500 cursor-pointer';
    }
    if (key === result.correctKey) return 'border-status-success-text bg-status-success-bg';
    if (key === picked) return 'border-status-danger-text bg-status-danger-bg';
    return 'border-border-default opacity-55';
  };

  return (
    <div className="rounded-xl border border-indigo-100 dark:border-indigo-400/20 bg-surface px-4 sm:px-5 py-4">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        {total > 1 && <span className="text-[12px] font-extrabold text-indigo-700 dark:text-indigo-300">Q{n}</span>}
        {q.examSource && <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-400 text-indigo-950">{q.examSource}</span>}
      </div>
      <div className="text-[16px] font-semibold text-text-primary leading-[1.7]">
        {q.matchLists ? <MatchListsView stem={q.questionText} matchLists={q.matchLists} /> : <p className="whitespace-pre-line">{q.questionText}</p>}
        {q.statements?.length > 0 && (
          <ol className="my-3 space-y-1.5">
            {q.statements.map((s, i) => <li key={i} className="font-medium whitespace-pre-line">{s}</li>)}
          </ol>
        )}
      </div>
      <div className={`grid gap-2 mt-3 ${q.options.every((o) => (o.text || '').length <= 45) ? 'sm:grid-cols-2' : ''}`}>
        {q.options.map((o) => (
          <button
            key={o.key}
            onClick={() => pick(o.key)}
            disabled={!!result || busy}
            className={`flex items-center gap-2.5 text-left rounded-lg border-2 px-3 py-2.5 text-[15px] font-medium text-text-primary bg-surface transition-colors ${optionCls(o.key)}`}
          >
            <span className="w-7 h-7 flex-shrink-0 rounded-full border border-indigo-300 flex items-center justify-center text-[13px] font-extrabold">{o.key}</span>
            <span className="leading-snug">{o.text}</span>
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-status-danger-text mt-2">{error}</p>}
      {result && (
        <div className={`mt-3 rounded-lg px-3.5 py-2.5 border-l-4 ${result.correct ? 'bg-status-success-bg border-l-status-success-text' : 'bg-status-danger-bg border-l-status-danger-text'}`}>
          <p className={`text-[14px] font-extrabold ${result.correct ? 'text-status-success-text' : 'text-status-danger-text'}`}>
            {result.correct ? '✓ Correct!' : `✗ Not quite — the answer is ${result.correctKey}`}
          </p>
          {result.whyCorrect && <p className="text-[15px] text-text-primary leading-[1.7] whitespace-pre-line mt-1.5">{result.whyCorrect}</p>}
        </div>
      )}
    </div>
  );
}
