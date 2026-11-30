import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, ChevronDown, RotateCcw, Check, LayoutGrid, BookOpenText, Target, Sparkles, FileQuestion } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';
import { getOverview, getSection, getSectionResearch, answerQuestion, resetSection } from '../lib/tdhApi';
import { cn } from '../components/tdh/ui/utils';
import { Button } from '../components/tdh/ui/button';
import { Progress } from '../components/tdh/ui/progress';
import { ToggleGroup, ToggleGroupItem } from '../components/tdh/ui/toggle-group';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../components/tdh/ui/collapsible';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../components/tdh/ui/tooltip';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '../components/tdh/ui/sheet';
import { PyqBody, AnswerOptions, Verdict, Research, Practice, TypeMark, Ring } from '../components/tdh/reader/Reader';
import { useReadingFont, readerVars, useStickyTopOffset } from '../components/tdh/reader/readerPrefs';

// PYQ & TDH Research — try the PYQ, see the answer, then read the TDH Research around
// it, and answer the practice MCQs written from that research. One question per screen.

const POS_KEY = 'tdh:last';
const remember = (v) => { try { localStorage.setItem(POS_KEY, JSON.stringify(v)); } catch { /* private mode */ } };
const recall = () => { try { return JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch { return null; } };

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// Reader preferences (text size + serif/sans), remembered per browser.
const READER_KEY = 'tdh:reader';
const NAV_KEY = 'tdh:navOpen';
const READER_DEFAULT = { size: 'md', font: 'serif', width: 'wide' };
const loadReader = () => { try { return { ...READER_DEFAULT, ...JSON.parse(localStorage.getItem(READER_KEY) || '{}') }; } catch { return READER_DEFAULT; } };
const saveReader = (v) => { try { localStorage.setItem(READER_KEY, JSON.stringify(v)); } catch { /* private mode */ } };

export default function TdhResearch() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // { setId, section, index? }
  useReadingFont();

  const load = useCallback(() => getOverview().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  if (open) {
    return (
      <TopicView
        key={`${open.setId}-${open.section}`}
        setId={open.setId}
        number={open.section}
        startIndex={open.index || 0}
        startMode={open.mode || null}
        onBack={() => { setOpen(null); load(); }}
        onOpenSection={(section) => setOpen({ setId: open.setId, section, mode: 'pyq' })}
      />
    );
  }

  if (!data && !error) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;
  const last = recall();

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12 overflow-x-clip">
      <header className="relative overflow-hidden rounded-2xl border border-teal-900/10 bg-surface px-6 pb-7 pt-8 shadow-[0_1px_2px_rgba(15,60,55,0.04),0_18px_44px_-30px_rgba(15,90,80,0.35)] sm:px-10 sm:pb-9 sm:pt-10 dark:border-teal-300/10">
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-600 via-teal-500 to-emerald-400" />
        <div className="max-w-3xl space-y-3.5">
          <p className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700 ring-1 ring-teal-700/15 dark:bg-teal-950/50 dark:text-teal-300">
            <Sparkles className="size-3.5" /> The Dark Horse · Exclusive
          </p>
          <h1 className="font-display text-[36px] sm:text-[48px] font-semibold leading-[1.05] tracking-[-0.02em] text-text-primary">
            PYQ &amp; <span className="text-teal-700 dark:text-teal-300">TDH Research</span>
          </h1>
          <p className="text-[16px] leading-7 text-text-secondary sm:text-[17px]">
            Every previous-year question opens up into TDH Research — the facts, figures and
            concepts around it that the next paper can ask — with a practice question built from it.
          </p>
        </div>
        <ol className="mt-7 grid gap-2.5 sm:grid-cols-3">
          {[
            [Target, 'Attempt the PYQ', 'Answer or skip — the key is revealed.'],
            [BookOpenText, 'Read the TDH Research', 'Topics, insights and key terms around it.', true],
            [Check, 'Practice from it', 'A fresh MCQ written from the research.'],
          ].map(([Icon, title, sub, star], i) => (
            <li key={title} className={cn('flex items-start gap-3 rounded-xl border px-4 py-3.5', star ? 'border-teal-600/40 bg-teal-50 dark:border-teal-400/40 dark:bg-teal-950/40' : 'border-border-default bg-surface')}>
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', star ? 'bg-teal-700 text-white' : 'bg-sunken text-text-secondary')}><Icon className="size-4" /></span>
              <span className="min-w-0">
                <span className={cn('block text-[14.5px] font-semibold', star ? 'text-teal-900 dark:text-teal-100' : 'text-text-primary')}>{i + 1}. {title}</span>
                <span className="block text-[12.5px] leading-5 text-text-tertiary">{sub}</span>
              </span>
            </li>
          ))}
        </ol>
      </header>

      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}
      {data?.sets.length === 0 && (
        <div className="rounded-xl border border-dashed border-border-default p-12 text-center text-text-tertiary">Nothing here yet — check back soon.</div>
      )}

      {data?.sets.map((s) => {
        const resume = last && last.setId === s._id && s.sections.find((x) => x.number === last.section);
        return (
          <section key={s._id} className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 font-display text-[24px] font-semibold tracking-[-0.01em] text-text-primary">
                  {s.title}
                  {!s.isPublished && <span className="rounded-[4px] bg-amber-100 px-1.5 py-0.5 font-sans text-[10.5px] font-semibold uppercase tracking-wider text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">Draft</span>}
                </h2>
                <p className="mt-1 text-[14px] text-text-tertiary">
                  {s.subject}
                  <span className="mx-2 text-border-default">/</span>{s.total} PYQs
                  <span className="mx-2 text-border-default">/</span>{s.done} attempted
                  {s.done ? <><span className="mx-2 text-border-default">/</span><span className="text-text-secondary font-medium">{pct(s.correct, s.done)}% accuracy</span></> : null}
                </p>
              </div>
              {resume && (
                <Button onClick={() => setOpen({ setId: s._id, section: last.section, index: last.index, mode: last.mode || 'pyq' })} className="max-w-full">
                  <span className="truncate">Continue · {resume.title}</span>
                  <ArrowRight />
                </Button>
              )}
            </div>
            <Progress value={pct(s.done, s.total)} aria-label="Set progress" />

            <ol className="overflow-hidden rounded-xl border border-border-default bg-surface divide-y divide-border-default">
              {s.sections.map((sec) => {
                const p = pct(sec.done, sec.total);
                return (
                  <li key={sec.number}>
                    <button
                      onClick={() => setOpen({ setId: s._id, section: sec.number })}
                      className="group grid w-full cursor-pointer grid-cols-[2rem_1fr_auto_auto] items-center gap-x-3 px-4 py-4 text-left transition-colors hover:bg-surface-raised sm:grid-cols-[2.75rem_1fr_auto_auto] sm:gap-x-5 sm:px-6 sm:py-5"
                    >
                      <span className="font-display text-[18px] tabular-nums text-text-tertiary group-hover:text-brand">{String(sec.number).padStart(2, '0')}</span>
                      <span className="min-w-0">
                        <span className="block text-[15.5px] font-semibold leading-snug text-text-primary group-hover:text-brand sm:text-[16.5px]">{sec.title}</span>
                        <span className="mt-1 block text-[12.5px] text-text-tertiary">
                          {sec.total} PYQs · {sec.conceptual} conceptual{sec.done ? ` · ${pct(sec.correct, sec.done)}% accuracy` : ''}
                        </span>
                      </span>
                      <span className="flex items-center gap-2.5">
                        <span className="hidden text-right text-[12px] font-medium tabular-nums text-text-tertiary sm:block">
                          {sec.done === sec.total && sec.total ? <span className="text-brand">Completed</span> : sec.done ? `${sec.done} of ${sec.total}` : 'Start'}
                        </span>
                        <span className="relative grid place-items-center">
                          <Ring value={p} done={sec.done === sec.total && sec.total > 0} />
                          {sec.done === sec.total && sec.total > 0 && <Check className="absolute size-3.5 text-brand" strokeWidth={3} />}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-text-tertiary transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'todo', label: 'Not attempted' },
  { key: 'wrong', label: 'Got wrong' },
  { key: 'Factual', label: 'Factual' },
  { key: 'Conceptual', label: 'Conceptual' },
];

const matches = (q, f) => {
  if (f === 'todo') return !q.attempt;
  if (f === 'wrong') return !!q.attempt && !q.attempt.correct;
  if (f === 'Factual' || f === 'Conceptual') return q.type === f;
  return true;
};

// Navigator states: answered right / wrong, answer viewed without picking, not attempted.
const navState = (x) => (!x.attempt ? 'todo' : !x.attempt.picked ? 'seen' : x.attempt.correct ? 'right' : 'wrong');
const NAV = {
  current: { label: 'Current', cell: 'bg-brand border-brand text-text-on-accent font-semibold shadow-[0_1px_3px_rgba(13,122,86,0.35)]', swatch: 'bg-brand border-brand' },
  right: { label: 'Correct', cell: 'bg-emerald-50 border-emerald-600/20 text-emerald-800 hover:border-emerald-600/50 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-400/20', swatch: 'bg-emerald-50 border-emerald-600/30 dark:bg-emerald-950/40' },
  wrong: { label: 'Incorrect', cell: 'bg-rose-50 border-rose-600/20 text-rose-700 hover:border-rose-600/50 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-400/20', swatch: 'bg-rose-50 border-rose-600/30 dark:bg-rose-950/40' },
  seen: { label: 'Viewed', cell: 'bg-sunken border-transparent text-text-secondary hover:border-border-default', swatch: 'bg-sunken border-border-default' },
  todo: { label: 'Not attempted', cell: 'bg-surface border-border-default text-text-tertiary hover:border-brand/60 hover:text-brand', swatch: 'bg-surface border-border-default' },
};

// The "PYQ Questions" box of a topic: attempt the PYQs one by one. Section data is owned
// by TopicView so the hub's counts stay live.
function PyqView({ data, setData, setId, number, startIndex, reader, updateReader, topOffset, header, researchIndexOf, onOpenResearch, onResult, onBack, onOpenSection }) {
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [currentId, setCurrentId] = useState(() => data.questions[Math.min(startIndex, data.questions.length - 1)]?._id || null);
  const [busy, setBusy] = useState(false);
  // Question grid: open by default on desktop, folded on phones; the student's choice is remembered.
  const [navOpen, setNavOpen] = useState(() => {
    try {
      const saved = localStorage.getItem(NAV_KEY);
      if (saved !== null) return saved === '1';
    } catch { /* private mode */ }
    return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
  });
  // The question navigator lives in a slide-out drawer on every screen size, so the page
  // keeps two areas: the PYQ and its TDH Research side by side.
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggleNav = (open) => {
    setNavOpen(open);
    try { localStorage.setItem(NAV_KEY, open ? '1' : '0'); } catch { /* private mode */ }
  };

  const list = useMemo(() => (data ? data.questions.filter((q) => matches(q, filter) || q._id === currentId) : []), [data, filter, currentId]);
  const idx = Math.max(0, list.findIndex((q) => q._id === currentId));
  const q = list[idx];
  const fullIndex = data ? data.questions.findIndex((x) => x._id === q?._id) : 0;

  useEffect(() => {
    if (q) remember({ setId, section: number, index: fullIndex, mode: 'pyq' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [q?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((d) => {
    const next = list[idx + d];
    if (next) setCurrentId(next._id);
  }, [list, idx]);

  const pick = useCallback(async (key) => {
    if (!q || q.attempt || busy) return;
    setBusy(true);
    try {
      const r = await answerQuestion(q._id, key);
      setData((d) => ({ ...d, questions: d.questions.map((x) => (x._id === q._id ? { ...x, attempt: r.attempt, reveal: r.reveal } : x)) }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, [q, busy]);

  // ← → to move, a–d to answer.
  useEffect(() => {
    const onKey = (e) => {
      if (drawerOpen || e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (/^[a-d]$/i.test(e.key) && q && !q.attempt) pick(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, pick, q, drawerOpen]);

  const total = data.questions.length;
  const done = data.questions.filter((x) => x.attempt).length;
  const correct = data.questions.filter((x) => x.attempt?.correct).length;
  const wrong = data.questions.filter((x) => x.attempt?.picked && !x.attempt.correct).length;
  const nextSection = data.sections.find((s) => s.number > number);

  const applyFilter = (key) => {
    if (!key) return; // ToggleGroup sends '' when the active item is clicked again
    setFilter(key);
    const first = data.questions.find((x) => matches(x, key));
    if (first && !matches(q, key)) setCurrentId(first._id);
  };

  const restart = async () => {
    if (!window.confirm('Clear your answers in this section and start again?')) return;
    await resetSection(setId, number);
    setData((d) => ({ ...d, questions: d.questions.map((x) => ({ ...x, attempt: null, reveal: undefined })) }));
    setCurrentId(data.questions[0]?._id);
    setFilter('all');
  };

  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, data.questions.filter((x) => matches(x, f.key)).length]));

  // One panel, two homes: the desktop sidebar and the phone drawer.
  const renderPanel = (inDrawer) => (
    <div className={cn(
      'bg-surface',
      inDrawer
        ? 'flex-1 overflow-y-auto [scrollbar-width:thin]'
        : 'rounded-xl border border-border-default shadow-[0_1px_2px_rgba(31,26,20,0.04)] max-h-[calc(100vh-var(--tdh-top,0px)-2rem)] overflow-y-auto [scrollbar-width:thin]',
    )}>
      <div className={cn('flex items-center justify-between gap-2 border-b border-border-default px-4 sm:px-5', inDrawer ? 'py-3.5 pr-12' : 'py-2')}>
        {inDrawer ? (
          <div>
            <SheetTitle>Questions</SheetTitle>
            <SheetDescription>{data.section.title}</SheetDescription>
          </div>
        ) : (
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">Navigator</span>
        )}
      </div>
          {/* progress */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-text-primary">
                <span className="font-display text-[28px] font-semibold leading-none tabular-nums">{q ? fullIndex + 1 : '–'}</span>
                <span className="ml-1 text-[14px] text-text-tertiary tabular-nums">of {total}</span>
              </p>
              <span className="text-[12px] font-medium text-text-tertiary">Question</span>
            </div>
            <div className="space-y-2">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Questions attempted" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <div className="h-full bg-brand transition-[width] duration-500" style={{ width: `${pct(correct, total)}%` }} />
                <div className="h-full bg-rose-400/80 transition-[width] duration-500" style={{ width: `${pct(wrong, total)}%` }} />
                <div className="h-full bg-text-tertiary/30 transition-[width] duration-500" style={{ width: `${pct(done - correct - wrong, total)}%` }} />
              </div>
              <dl className="grid grid-cols-3 divide-x divide-border-default text-center">
                <div className="pr-2">
                  <dd className="text-[16px] font-semibold tabular-nums text-text-primary">{done}<span className="text-[12px] font-normal text-text-tertiary">/{total}</span></dd>
                  <dt className="text-[11.5px] text-text-tertiary">Attempted</dt>
                </div>
                <div className="px-2">
                  <dd className="text-[16px] font-semibold tabular-nums text-text-primary">{correct}</dd>
                  <dt className="text-[11.5px] text-text-tertiary">Correct</dt>
                </div>
                <div className="pl-2">
                  <dd className={cn('text-[16px] font-semibold tabular-nums', done ? 'text-brand' : 'text-text-tertiary')}>{done ? `${pct(correct, done)}%` : '—'}</dd>
                  <dt className="text-[11.5px] text-text-tertiary">Accuracy</dt>
                </div>
              </dl>
            </div>
          </div>

          {/* filters */}
          <div className="border-t border-border-default px-2 py-2 sm:px-3">
            <ToggleGroup type="single" value={filter} onValueChange={applyFilter} aria-label="Filter questions" className="flex-wrap gap-1 lg:flex-col lg:gap-0.5">
              {FILTERS.map((f) => (
                <ToggleGroupItem
                  key={f.key}
                  value={f.key}
                  className="group rounded-md px-2.5 py-1.5 hover:bg-sunken data-[state=on]:bg-accent-soft-bg lg:w-full lg:justify-between"
                >
                  <span>{f.label}</span>
                  <span className="text-[12px] tabular-nums text-text-tertiary group-data-[state=on]:text-brand">{counts[f.key]}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {/* navigator */}
          <Collapsible open={inDrawer || navOpen} onOpenChange={toggleNav} className="border-t border-border-default">
            <CollapsibleTrigger className={cn('flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-semibold text-text-secondary hover:bg-surface-raised hover:text-text-primary sm:px-5', inDrawer && 'hidden')}>
              <LayoutGrid className="size-4" /> Questions
              <span className="text-[12px] font-normal tabular-nums text-text-tertiary">{done}/{total} done</span>
              <ChevronDown className={cn('ml-auto size-4 text-text-tertiary transition-transform', navOpen && 'rotate-180')} />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-4 pb-4 sm:px-5 space-y-4">
                <div className="grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5 lg:grid-cols-6">
                  {data.questions.map((x, i) => {
                    const isCurrent = x._id === currentId;
                    const state = navState(x);
                    const hidden = !matches(x, filter) && !isCurrent;
                    return (
                      <Tooltip key={x._id}>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => { setCurrentId(x._id); if (inDrawer) setDrawerOpen(false); }}
                            aria-label={`Question ${i + 1}, ${NAV[state].label}`}
                            aria-current={isCurrent ? 'true' : undefined}
                            className={cn(
                              'aspect-square w-full min-w-0 cursor-pointer rounded-md border text-[12px] font-medium tabular-nums transition-colors',
                              NAV[isCurrent ? 'current' : state].cell,
                              hidden && 'opacity-30',
                            )}
                          >
                            {i + 1}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Q{i + 1} · {NAV[state].label}{x.type ? ` · ${x.type}` : ''}</TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px] text-text-tertiary sm:flex sm:flex-wrap sm:gap-x-4 lg:grid">
                  {['current', 'right', 'wrong', 'seen', 'todo'].map((k) => (
                    <li key={k} className="inline-flex items-center gap-1.5">
                      <span className={cn('size-2.5 rounded-[3px] border', NAV[k].swatch)} />
                      {NAV[k].label}
                    </li>
                  ))}
                </ul>
              </div>
            </CollapsibleContent>
          </Collapsible>

          {/* reading preferences */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border-default px-4 py-3 sm:px-5">
            <span className="text-[12px] font-medium text-text-tertiary">Reading</span>
            <div className="flex items-center gap-2">
              <ToggleGroup type="single" value={reader.font} onValueChange={(v) => v && updateReader({ font: v })} aria-label="Reading font" className="rounded-md border border-border-default p-0.5">
                <ToggleGroupItem value="serif" aria-label="Serif" className="rounded-[5px] px-2 py-0.5 text-[13px] [font-family:Literata,Georgia,serif] data-[state=on]:bg-sunken data-[state=on]:text-text-primary">Ag</ToggleGroupItem>
                <ToggleGroupItem value="sans" aria-label="Sans-serif" className="rounded-[5px] px-2 py-0.5 text-[13px] data-[state=on]:bg-sunken data-[state=on]:text-text-primary">Ag</ToggleGroupItem>
              </ToggleGroup>
              <ToggleGroup type="single" value={reader.size} onValueChange={(v) => v && updateReader({ size: v })} aria-label="Text size" className="items-baseline rounded-md border border-border-default p-0.5">
                {[['sm', 'text-[11px]', 'Small text'], ['md', 'text-[13.5px]', 'Medium text'], ['lg', 'text-[16px]', 'Large text']].map(([v, cls, label]) => (
                  <ToggleGroupItem key={v} value={v} aria-label={label} className={cn('rounded-[5px] px-1.5 py-0.5 font-semibold leading-none data-[state=on]:bg-sunken data-[state=on]:text-text-primary', cls)}>A</ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="flex w-full items-center justify-between gap-3">
              <span className="text-[12px] font-medium text-text-tertiary">Line width</span>
              <ToggleGroup type="single" value={reader.width} onValueChange={(v) => v && updateReader({ width: v })} aria-label="Line width" className="rounded-md border border-border-default p-0.5">
                {[['focus', 'Focus'], ['wide', 'Wide']].map(([v, label]) => (
                  <ToggleGroupItem key={v} value={v} className="rounded-[5px] px-2 py-0.5 text-[12px] data-[state=on]:bg-sunken data-[state=on]:text-text-primary">{label}</ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </div>

          {done > 0 && (
            <div className="border-t border-border-default px-2 py-1.5">
              <Button variant="ghost" size="sm" onClick={restart} className="w-full justify-start text-text-tertiary hover:text-rose-600">
                <RotateCcw /> Start this section again
              </Button>
            </div>
          )}
    </div>
  );

  return (
    <TooltipProvider delayDuration={250}>
      <div style={{ ...readerVars(reader), '--tdh-top': `${topOffset}px` }} className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-8 sm:pt-8 overflow-x-clip">
        {header}

        {/* slim bar: position, progress, prev/next and the question drawer */}
        <div className="sticky z-20 -mx-4 mb-6 border-y border-border-default bg-page/90 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" style={{ top: 'var(--tdh-top, 0px)' }}>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => setDrawerOpen(true)} className="bg-surface">
              <LayoutGrid /> Questions
            </Button>
            <span className="text-[13.5px] font-semibold tabular-nums text-text-primary">
              Q {q ? fullIndex + 1 : '–'}<span className="font-normal text-text-tertiary"> / {total}</span>
            </span>
            <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
              <div className="flex h-1.5 w-full max-w-md overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Questions attempted" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <div className="h-full bg-brand transition-[width] duration-500" style={{ width: `${pct(correct, total)}%` }} />
                <div className="h-full bg-rose-400/80 transition-[width] duration-500" style={{ width: `${pct(wrong, total)}%` }} />
                <div className="h-full bg-text-tertiary/30 transition-[width] duration-500" style={{ width: `${pct(done - correct - wrong, total)}%` }} />
              </div>
              <span className="shrink-0 text-[12.5px] tabular-nums text-text-tertiary">
                {done} done{done ? ` · ${pct(correct, done)}% correct` : ''}
              </span>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <Button variant="ghost" size="icon" disabled={idx <= 0} onClick={() => go(-1)} aria-label="Previous question" className="size-8"><ArrowLeft /></Button>
              <Button variant="ghost" size="icon" disabled={idx >= list.length - 1} onClick={() => go(1)} aria-label="Next question" className="size-8"><ArrowRight /></Button>
            </div>
          </div>
        </div>

        <main className="min-w-0">
            {error && <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}

            {done === total && total > 0 && (
              <div className="mx-auto mb-6 flex max-w-5xl flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-accent-soft-bg px-5 py-4">
                <Check className="size-5 shrink-0 text-brand" strokeWidth={2.5} />
                <p className="min-w-0 flex-1 text-[14.5px] text-text-primary">
                  <span className="font-semibold">All {total} PYQs attempted.</span>{' '}
                  <span className="text-text-secondary">See where you're strong and where you're lacking in this topic.</span>
                </p>
                <Button onClick={onResult}>See your result <ArrowRight /></Button>
              </div>
            )}

            {q ? (
              <QuestionView
                key={q._id} q={q} position={fullIndex + 1} total={total} busy={busy} onPick={pick}
                onResearch={researchIndexOf(q._id) >= 0 ? () => onOpenResearch(researchIndexOf(q._id)) : undefined}
              />
            ) : (
              <p className="rounded-xl border border-dashed border-border-default py-16 text-center text-text-tertiary">No questions match this filter.</p>
            )}

            {/* pager */}
            <nav className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-border-default pt-6 pb-10">
              <Button variant="outline" disabled={idx <= 0} onClick={() => go(-1)}>
                <ArrowLeft /> Previous
              </Button>
              <span className="hidden md:block text-[12px] text-text-tertiary">
                <kbd className="rounded border border-border-default bg-surface px-1.5 py-0.5 font-sans text-[11px]">A–D</kbd> answer
                <span className="mx-2">·</span>
                <kbd className="inline-flex items-center gap-0.5 rounded border border-border-default bg-surface px-1 py-0.5 align-middle"><ArrowLeft className="size-3" /><ArrowRight className="size-3" /></kbd> move
              </span>
              {idx < list.length - 1 ? (
                <Button onClick={() => go(1)}>Next question <ArrowRight /></Button>
              ) : done === total && total > 0 ? (
                <Button onClick={onResult}>See your result <ArrowRight /></Button>
              ) : nextSection ? (
                <Button onClick={() => onOpenSection(nextSection.number)} className="max-w-full">
                  <span className="truncate">Next section: {nextSection.title}</span> <ArrowRight />
                </Button>
              ) : (
                <Button onClick={onBack}><Check /> Back to topic</Button>
              )}
            </nav>
        </main>

        {/* question navigator: slide-out drawer on every screen */}
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent>{renderPanel(true)}</SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  );
}

function QuestionView({ q, position, total, busy, onPick, onResearch }) {
  const r = q.reveal;
  const picked = q.attempt?.picked || '';
  const answerText = r && q.options.find((o) => o.key === r.answer)?.text;

  return (
    <article className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-border-default bg-surface shadow-[0_1px_2px_rgba(31,26,20,0.04),0_12px_32px_-20px_rgba(31,26,20,0.12)]">
      <div className="p-5 sm:p-8">
        <p className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-text-tertiary">
          <span className="font-semibold text-text-primary">Question {position}<span className="font-normal text-text-tertiary"> / {total}</span></span>
          {(q.examSource || q.year) && <><span className="text-border-default">|</span><span className="font-medium text-text-secondary">{q.examSource || q.year}</span></>}
          {q.type && <><span className="text-border-default">|</span><TypeMark type={q.type} /></>}
        </p>
        <PyqBody text={q.questionText} lines={q.lines} />
        <div className="mt-8">
          <AnswerOptions options={q.options} picked={picked} answer={r?.answer || ''} onPick={onPick} disabled={busy} />
        </div>
        {!q.attempt && (
          <div className="mt-5 flex justify-end">
            <Button variant="link" size="sm" onClick={() => onPick('')} disabled={busy} className="text-[13px] text-text-tertiary hover:text-brand">
              Skip and show answer
            </Button>
          </div>
        )}
      </div>
      {r && <Verdict picked={picked} correct={q.attempt.correct} answer={r.answer} answerText={answerText} onResearch={onResearch} />}
    </article>
  );
}

/* ------------------------------------------------------------ topic hub */

const MODES = [
  { key: 'pyq', label: 'PYQ Questions', icon: FileQuestion },
  { key: 'tdh', label: 'TDH Research', icon: BookOpenText },
];

/** A topic opens on two boxes — PYQ Questions and TDH Research — and each opens its own view. */
function TopicView({ setId, number, startIndex, startMode, onBack, onOpenSection }) {
  const [pyq, setPyq] = useState(null);
  const [tdh, setTdh] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState(startMode);
  // Where each view opens; bumping `seq` remounts the view at that index.
  const [jump, setJump] = useState({ index: startIndex || 0, seq: 0 });
  const [reader, setReader] = useState(loadReader);
  const updateReader = (patch) => setReader((r) => { const next = { ...r, ...patch }; saveReader(next); return next; });
  const topOffset = useStickyTopOffset();

  useEffect(() => {
    Promise.all([getSection(setId, number), getSectionResearch(setId, number)])
      .then(([a, b]) => { setPyq(a); setTdh(b); })
      .catch((e) => setError(e.message));
  }, [setId, number]);

  const restartPyqs = async () => {
    if (!window.confirm('Clear your answers in this topic and attempt the PYQs again?')) return;
    try {
      await resetSection(setId, number);
      setPyq((d) => ({ ...d, questions: d.questions.map((x) => ({ ...x, attempt: null, reveal: undefined })) }));
      setJump((j) => ({ index: 0, seq: j.seq + 1 }));
      setMode('pyq');
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e.message);
    }
  };

  const openMode = useCallback((m, index = 0) => {
    setJump((j) => ({ index, seq: j.seq + 1 }));
    setMode(m);
    window.scrollTo({ top: 0 });
  }, []);

  if (error && !pyq) return <div className="max-w-3xl mx-auto px-4 py-10"><p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p></div>;
  if (!pyq || !tdh) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;

  const researchIndexOf = (qid) => tdh.items.findIndex((x) => String(x._id) === String(qid));
  const pyqIndexOf = (qid) => pyq.questions.findIndex((x) => String(x._id) === String(qid));

  const header = (
    <header className="mb-6 sm:mb-8 space-y-4">
      <Button variant="ghost" size="sm" onClick={mode ? () => { setMode(null); window.scrollTo({ top: 0 }); } : onBack} className="-ml-2.5 text-text-tertiary">
        <ArrowLeft /> {mode ? 'Back to topic' : 'All topics'}
      </Button>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-medium text-text-tertiary">
            {pyq.set.title}<span className="mx-2 text-border-default">/</span>
            <span className="text-brand font-semibold">Section {number}</span>
          </p>
          <h1 className="mt-1 font-display text-[26px] sm:text-[32px] font-semibold leading-tight tracking-[-0.015em] text-text-primary">{pyq.section.title}</h1>
        </div>
        {mode && (
          <ToggleGroup type="single" value={mode === 'result' ? 'pyq' : mode} onValueChange={(v) => v && v !== mode && openMode(v)} aria-label="Switch view" className="rounded-lg border border-border-default bg-surface p-1">
            {MODES.map(({ key, label, icon: Icon }) => (
              <ToggleGroupItem
                key={key} value={key}
                className={cn('gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold text-text-secondary', key === 'tdh' ? 'data-[state=on]:bg-teal-700 data-[state=on]:text-white' : 'data-[state=on]:bg-brand data-[state=on]:text-text-on-accent')}
              >
                <Icon className="size-4" /> {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>
    </header>
  );

  const wrap = (children) => (
    <TooltipProvider delayDuration={250}>
      <div style={{ ...readerVars(reader), '--tdh-top': `${topOffset}px` }} className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-8 sm:pt-8 overflow-x-clip">
        {children}
      </div>
    </TooltipProvider>
  );

  if (mode === 'pyq') {
    return (
      <PyqView
        key={`pyq-${jump.seq}`}
        data={pyq} setData={setPyq} setId={setId} number={number} startIndex={jump.index}
        reader={reader} updateReader={updateReader} topOffset={topOffset} header={header}
        researchIndexOf={researchIndexOf} onOpenResearch={(i) => openMode('tdh', i)}
        onResult={() => openMode('result')}
        onBack={() => { setMode(null); window.scrollTo({ top: 0 }); }} onOpenSection={onOpenSection}
      />
    );
  }

  if (mode === 'result') {
    return wrap(
      <>
        {header}
        <TopicResult
          data={pyq}
          researchIndexOf={researchIndexOf}
          onRevise={(i) => openMode('tdh', i)}
          onReview={(qid) => openMode('pyq', Math.max(0, pyqIndexOf(qid)))}
          onRestart={restartPyqs}
          onResearch={tdh.items.length ? () => openMode('tdh', 0) : undefined}
        />
      </>,
    );
  }

  if (mode === 'tdh') {
    return wrap(
      <>
        {header}
        <ResearchView
          key={`tdh-${jump.seq}`}
          data={tdh} setId={setId} number={number} startIndex={jump.index}
          onOpenPyq={(qid) => openMode('pyq', Math.max(0, pyqIndexOf(qid)))}
          onDone={() => { setMode(null); window.scrollTo({ top: 0 }); }}
        />
      </>,
    );
  }

  // hub: the two boxes
  const total = pyq.questions.length;
  const done = pyq.questions.filter((x) => x.attempt).length;
  const correct = pyq.questions.filter((x) => x.attempt?.correct).length;
  const topics = tdh.items.reduce((n, x) => n + x.research.length, 0);
  const insights = tdh.items.reduce((n, x) => n + x.note.length, 0);
  const practice = tdh.items.reduce((n, x) => n + x.practice.length, 0);

  return wrap(
    <>
      {header}
      <div className="grid gap-5 md:grid-cols-2 lg:gap-7">
        {/* PYQ Questions */}
        <button
          type="button"
          onClick={() => (done === total && total > 0 ? openMode('result') : openMode('pyq', Math.max(0, pyq.questions.findIndex((x) => !x.attempt))))}
          className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-border-default bg-surface p-6 text-left shadow-[0_1px_2px_rgba(31,26,20,0.04),0_18px_44px_-30px_rgba(31,26,20,0.25)] transition-all hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[0_24px_50px_-28px_rgba(13,122,86,0.4)] sm:p-8"
        >
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-brand" />
          <span className="grid size-12 place-items-center rounded-xl bg-accent-soft-bg text-brand"><FileQuestion className="size-6" /></span>
          <span className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-text-tertiary">Box 1 · Attempt</span>
          <span className="mt-1 font-display text-[26px] font-semibold leading-tight text-text-primary sm:text-[30px]">PYQ Questions</span>
          <span className="mt-2 text-[15px] leading-6 text-text-secondary">Attempt the previous-year questions of this topic one by one — the answer is shown after you pick.</span>
          <span className="mt-6 flex flex-wrap gap-2 text-[13px]">
            <span className="rounded-full bg-sunken px-3 py-1 font-semibold text-text-primary">{total} PYQs</span>
            <span className="rounded-full bg-sunken px-3 py-1 text-text-secondary">{done} attempted</span>
            {done > 0 && <span className="rounded-full bg-sunken px-3 py-1 text-text-secondary">{pct(correct, done)}% accuracy</span>}
          </span>
          <Progress value={pct(done, total)} aria-label="PYQs attempted" className="mt-4" />
          <span className="mt-6 inline-flex items-center gap-2 self-start rounded-lg bg-brand px-4 py-2.5 text-[14px] font-semibold text-text-on-accent">
            {done === 0 ? 'Start PYQs' : done === total ? 'See your result' : 'Continue PYQs'} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* TDH Research — the hero box */}
        <button
          type="button"
          disabled={!tdh.items.length}
          onClick={() => openMode('tdh', 0)}
          className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border-2 border-teal-600/40 bg-gradient-to-br from-teal-50 via-surface to-emerald-50/50 p-6 text-left shadow-[0_2px_4px_rgba(15,60,55,0.05),0_24px_60px_-30px_rgba(15,90,80,0.5)] transition-all hover:-translate-y-0.5 hover:border-teal-600/70 disabled:cursor-not-allowed disabled:opacity-60 sm:p-8 dark:border-teal-400/40 dark:from-teal-950/40 dark:to-emerald-950/20"
        >
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-600 via-teal-500 to-emerald-400" />
          <span className="flex items-center justify-between gap-3">
            <span className="grid size-12 place-items-center rounded-xl bg-teal-700 text-white shadow-sm"><BookOpenText className="size-6" /></span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-teal-700 ring-1 ring-teal-700/15 dark:bg-teal-950/60 dark:text-teal-300">
              <Sparkles className="size-3" /> Exclusive
            </span>
          </span>
          <span className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">Box 2 · Learn beyond the PYQ</span>
          <span className="mt-1 font-display text-[26px] font-semibold leading-tight text-teal-950 sm:text-[30px] dark:text-teal-50">TDH Research</span>
          <span className="mt-2 text-[15px] leading-6 text-text-secondary">The facts, figures and concepts around each PYQ that the next paper can ask — with a practice MCQ made from it.</span>
          <span className="mt-6 flex flex-wrap gap-2 text-[13px]">
            {tdh.items.length ? (
              <>
                <span className="rounded-full bg-white/80 px-3 py-1 font-semibold text-teal-900 ring-1 ring-teal-700/15 dark:bg-teal-950/60 dark:text-teal-100">{tdh.items.length} PYQs researched</span>
                {topics > 0 && <span className="rounded-full bg-white/80 px-3 py-1 text-teal-800 ring-1 ring-teal-700/15 dark:bg-teal-950/60 dark:text-teal-200">{topics} research topics</span>}
                {insights > 0 && <span className="rounded-full bg-white/80 px-3 py-1 text-teal-800 ring-1 ring-teal-700/15 dark:bg-teal-950/60 dark:text-teal-200">{insights} insights</span>}
                {practice > 0 && <span className="rounded-full bg-white/80 px-3 py-1 text-teal-800 ring-1 ring-teal-700/15 dark:bg-teal-950/60 dark:text-teal-200">{practice} practice MCQs</span>}
              </>
            ) : <span className="text-text-tertiary">No TDH Research for this topic yet.</span>}
          </span>
          <span className="mt-auto pt-6">
            <span className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-[14px] font-semibold text-white group-hover:bg-teal-800 dark:bg-teal-600">
              Open TDH Research <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </span>
        </button>
      </div>
    </>,
  );
}

/* ---------------------------------------------------------- topic result */

// The concept a PYQ tests: its title up to " - " ("Sectors of the Economy - Classifying…").
const conceptOf = (q) => {
  const t = String(q.reveal?.title || '').trim();
  return (t.split(/\s+[-–—]\s+/)[0] || t || `PYQ ${q.n || ''}`).replace(/\s*\((A-R|AR)\)\s*$/i, '').trim();
};
const ERAS = [
  ['2020 onwards', (y) => y >= 2020],
  ['2010 – 2019', (y) => y >= 2010 && y < 2020],
  ['2000 – 2009', (y) => y >= 2000 && y < 2010],
  ['Before 2000', (y) => y > 0 && y < 2000],
];
const band = (p) => (p >= 75 ? 'good' : p >= 50 ? 'mid' : 'low');
const BAND = {
  good: { bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300', label: 'Strong' },
  mid: { bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', label: 'Getting there' },
  low: { bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-300', label: 'Needs work' },
};

function ScoreRow({ label, right, total }) {
  const p = pct(right, total);
  const b = BAND[band(p)];
  return (
    <li className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[14px]">
        <span className="font-medium text-text-primary">{label}</span>
        <span className="tabular-nums text-text-tertiary"><span className={cn('font-semibold', b.text)}>{right}/{total}</span> · {p}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-sunken">
        <div className={cn('h-full rounded-full transition-[width] duration-700', b.bar)} style={{ width: `${Math.max(p, 2)}%` }} />
      </div>
    </li>
  );
}

/** After every PYQ of a topic is attempted: score, strong/weak areas and what to revise. */
function TopicResult({ data, researchIndexOf, onRevise, onReview, onRestart, onResearch }) {
  const qs = data.questions;
  const total = qs.length;
  const correct = qs.filter((x) => x.attempt?.correct).length;
  const wrong = qs.filter((x) => x.attempt?.picked && !x.attempt.correct).length;
  const skipped = qs.filter((x) => x.attempt && !x.attempt.picked).length;
  const score = pct(correct, total);
  const overall = BAND[band(score)];

  const byType = ['Factual', 'Conceptual']
    .map((t) => { const g = qs.filter((x) => x.type === t); return { label: t, total: g.length, right: g.filter((x) => x.attempt?.correct).length }; })
    .filter((g) => g.total);
  const byEra = ERAS
    .map(([label, test]) => { const g = qs.filter((x) => test(Number(x.year) || 0)); return { label, total: g.length, right: g.filter((x) => x.attempt?.correct).length }; })
    .filter((g) => g.total);

  // concepts: weakest first
  const concepts = [...qs.reduce((m, x) => {
    const c = conceptOf(x);
    const g = m.get(c) || { concept: c, total: 0, right: 0 };
    g.total += 1; if (x.attempt?.correct) g.right += 1;
    return m.set(c, g);
  }, new Map()).values()];
  const strong = concepts.filter((c) => c.right === c.total);
  const missed = qs.map((x, i) => ({ x, i })).filter(({ x }) => !x.attempt?.correct);
  const weakTypes = byType.filter((g) => pct(g.right, g.total) < 60);

  return (
    <div className="space-y-8">
      {/* score + breakdown: two areas */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="relative overflow-hidden rounded-2xl border border-border-default bg-surface p-6 sm:p-8">
          <span aria-hidden className={cn('absolute inset-x-0 top-0 h-1', overall.bar)} />
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-text-tertiary">Your result · PYQ Questions</p>
          <div className="mt-4 flex items-center gap-5">
            <div className="relative grid place-items-center">
              <Ring value={score} size={104} done />
              <span className="absolute font-display text-[28px] font-semibold tabular-nums text-text-primary">{score}%</span>
            </div>
            <div className="min-w-0">
              <p className={cn('font-display text-[26px] font-semibold leading-tight', overall.text)}>{overall.label}</p>
              <p className="mt-1 text-[14.5px] text-text-secondary">{correct} of {total} PYQs correct</p>
            </div>
          </div>
          <dl className="mt-6 grid grid-cols-3 divide-x divide-border-default rounded-xl border border-border-default text-center">
            {[[correct, 'Correct', 'text-emerald-700 dark:text-emerald-300'], [wrong, 'Wrong', 'text-rose-600 dark:text-rose-300'], [skipped, 'Skipped', 'text-text-secondary']].map(([n, l, c]) => (
              <div key={l} className="py-3">
                <dd className={cn('text-[20px] font-semibold tabular-nums', c)}>{n}</dd>
                <dt className="text-[12px] text-text-tertiary">{l}</dt>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {onResearch && <Button onClick={onResearch} className="bg-teal-700 text-white hover:bg-teal-800"><BookOpenText /> Open TDH Research</Button>}
            <Button variant="outline" onClick={onRestart}><RotateCcw /> Attempt again</Button>
          </div>
        </section>

        <section className="rounded-2xl border border-border-default bg-surface p-6 sm:p-8">
          <h2 className="font-display text-[20px] font-semibold text-text-primary">Where you stand</h2>
          {(weakTypes.length > 0 || missed.length > 0) && (
            <p className="mt-1 text-[14px] leading-6 text-text-secondary">
              {weakTypes.length > 0
                ? <>You're lacking in <span className="font-semibold text-rose-600 dark:text-rose-300">{weakTypes.map((g) => g.label).join(' and ')}</span> questions. </>
                : null}
              {missed.length > 0 ? `${missed.length} concept${missed.length === 1 ? '' : 's'} below need revision.` : ''}
            </p>
          )}
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">By question type</p>
              <ul className="space-y-4">{byType.map((g) => <ScoreRow key={g.label} {...g} />)}</ul>
            </div>
            <div>
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">By PYQ year</p>
              <ul className="space-y-4">{byEra.map((g) => <ScoreRow key={g.label} {...g} />)}</ul>
            </div>
          </div>
          {strong.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-tertiary">Strong in</p>
              <ul className="flex flex-wrap gap-1.5 text-[12.5px]">
                {strong.map((c) => <li key={c.concept} className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800 ring-1 ring-emerald-600/15 dark:bg-emerald-950/40 dark:text-emerald-200">{c.concept}</li>)}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* lacking: each missed PYQ with a way to fix it */}
      <section className="overflow-hidden rounded-2xl border border-rose-600/15 bg-surface">
        <div className="border-b border-border-default bg-rose-50/50 px-6 py-4 sm:px-8 dark:bg-rose-950/15">
          <h2 className="font-display text-[20px] font-semibold text-text-primary">Where you're lacking</h2>
          <p className="text-[13.5px] text-text-secondary">
            {missed.length ? 'Revise these concepts in TDH Research, then test yourself with its practice MCQ.' : 'Nothing — every PYQ in this topic is correct. 🎉'}
          </p>
        </div>
        {missed.length > 0 && (
          <ol className="divide-y divide-border-subtle">
            {missed.map(({ x, i }) => {
              const ri = researchIndexOf(x._id);
              const skippedQ = !x.attempt?.picked;
              return (
                <li key={x._id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:px-8">
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold tabular-nums', skippedQ ? 'bg-sunken text-text-secondary' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300')}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug text-text-primary">{x.reveal?.title || x.questionText}</p>
                    <p className="mt-0.5 text-[12.5px] text-text-tertiary">
                      {[x.year, x.type, skippedQ ? 'Skipped' : `You chose (${x.attempt.picked}) · answer (${x.reveal?.answer})`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button variant="ghost" size="sm" onClick={() => onReview(x._id)}>See PYQ</Button>
                    {ri >= 0 && (
                      <Button size="sm" onClick={() => onRevise(ri)} className="bg-teal-700 text-white hover:bg-teal-800">
                        <BookOpenText /> Revise in TDH Research
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

/* --------------------------------------------------------- research view */

/** The "TDH Research" box: each PYQ's research + insight, and the practice MCQ written from it. */
function ResearchView({ data, setId, number, startIndex, onOpenPyq, onDone }) {
  const items = data.items;
  const [i, setI] = useState(() => Math.min(Math.max(0, startIndex), Math.max(0, items.length - 1)));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pyqOpen, setPyqOpen] = useState(false);
  const it = items[i];

  useEffect(() => {
    if (it) remember({ setId, section: number, index: i, mode: 'tdh' });
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((d) => {
    setI((x) => {
      const n = Math.min(items.length - 1, Math.max(0, x + d));
      if (n !== x) window.scrollTo({ top: 0, behavior: 'smooth' });
      return n;
    });
  }, [items.length]);

  useEffect(() => {
    const onKey = (e) => {
      if (drawerOpen || pyqOpen || e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, drawerOpen, pyqOpen]);

  if (!it) return <p className="rounded-xl border border-dashed border-border-default py-16 text-center text-text-tertiary">No TDH Research for this topic yet.</p>;

  return (
    <>
      {/* slim bar */}
      <div className="sticky z-20 -mx-4 mb-6 border-y border-teal-900/10 bg-page/90 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" style={{ top: 'var(--tdh-top, 0px)' }}>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => setDrawerOpen(true)} className="bg-surface">
            <LayoutGrid /> All research
          </Button>
          <span className="text-[13.5px] font-semibold tabular-nums text-text-primary">
            {i + 1}<span className="font-normal text-text-tertiary"> / {items.length}</span>
          </span>
          <div className="hidden min-w-0 flex-1 sm:block">
            <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-sunken">
              <div className="h-full bg-teal-600 transition-[width] duration-500" style={{ width: `${pct(i + 1, items.length)}%` }} />
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <Button variant="ghost" size="icon" disabled={i <= 0} onClick={() => go(-1)} aria-label="Previous" className="size-8"><ArrowLeft /></Button>
            <Button variant="ghost" size="icon" disabled={i >= items.length - 1} onClick={() => go(1)} aria-label="Next" className="size-8"><ArrowRight /></Button>
          </div>
        </div>
      </div>

      {/* only the TDH Research and the practice MCQ made from it */}
      <div key={it._id} className="mx-auto max-w-[1180px] space-y-8">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-text-tertiary">
          <span className="font-semibold text-text-primary">{it.title || `PYQ ${it.position}`}</span>
          {(it.examSource || it.year) && <><span className="text-border-default">|</span><span>{it.examSource || it.year}</span></>}
        </p>
        <Research blocks={it.research} note={it.note} practiceCount={it.practice.length} />
        <Practice items={it.practice} />
      </div>

      {/* side button: the PYQ this research comes from */}
      <button
        type="button"
        onClick={() => setPyqOpen(true)}
        aria-label={`Show PYQ ${it.position}`}
        className="fixed right-0 top-1/2 z-30 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-2 rounded-l-xl border border-r-0 border-brand/30 bg-brand px-2 py-4 text-text-on-accent shadow-lg transition-[padding] hover:pr-3"
      >
        <FileQuestion className="size-4" />
        <span className="text-[12.5px] font-semibold tracking-wide [writing-mode:vertical-rl] rotate-180">PYQ {it.position}</span>
      </button>

      <Sheet open={pyqOpen} onOpenChange={setPyqOpen}>
        <SheetContent className="w-[min(94vw,560px)]">
          <div className="flex-1 overflow-y-auto bg-surface [scrollbar-width:thin]">
            <div className="border-b border-border-default px-5 py-3.5 pr-12">
              <SheetTitle>PYQ {it.position}</SheetTitle>
              <SheetDescription>
                {[it.examSource || it.year, it.type].filter(Boolean).join(' · ') || 'Previous-year question'}
              </SheetDescription>
            </div>
            <div className="p-5 sm:p-6">
              <PyqBody text={it.questionText} lines={it.lines} compact />
              <Button onClick={() => { setPyqOpen(false); onOpenPyq(it._id); }} className="mt-6">
                Attempt this PYQ <ArrowRight />
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* pager */}
      <nav className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-border-default pt-6 pb-10">
        <Button variant="outline" disabled={i <= 0} onClick={() => go(-1)}><ArrowLeft /> Previous</Button>
        {i < items.length - 1
          ? <Button onClick={() => go(1)} className="bg-teal-700 hover:bg-teal-800 text-white">Next research <ArrowRight /></Button>
          : <Button onClick={onDone}><Check /> Back to topic</Button>}
      </nav>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left">
          <div className="flex-1 overflow-y-auto bg-surface [scrollbar-width:thin]">
            <div className="border-b border-border-default px-4 py-3.5 pr-12 sm:px-5">
              <SheetTitle>TDH Research</SheetTitle>
              <SheetDescription>{data.section.title}</SheetDescription>
            </div>
            <ol className="divide-y divide-border-subtle">
              {items.map((x, k) => (
                <li key={x._id}>
                  <button
                    type="button"
                    onClick={() => { setI(k); setDrawerOpen(false); window.scrollTo({ top: 0 }); }}
                    aria-current={k === i ? 'true' : undefined}
                    className={cn('flex w-full cursor-pointer gap-3 px-4 py-3 text-left hover:bg-surface-raised sm:px-5', k === i && 'bg-teal-50 dark:bg-teal-950/40')}
                  >
                    <span className={cn('grid size-7 shrink-0 place-items-center rounded-md text-[12px] font-semibold tabular-nums', k === i ? 'bg-teal-700 text-white' : 'bg-sunken text-text-secondary')}>{x.position}</span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-[13.5px] leading-5 text-text-primary">{x.title || x.questionText}</span>
                      <span className="mt-0.5 block text-[11.5px] text-text-tertiary">
                        {[x.year, x.research.length && `${x.research.length} topics`, x.practice.length && `${x.practice.length} MCQ`].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
