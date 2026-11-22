import { useCallback, useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import { getOverview, getSection, answerQuestion, resetSection } from '../lib/tdhApi';
import { Rich, TypeChip, QuestionBody, Options, Blocks, NoteBox, PracticeMcq } from '../components/tdh/TdhParts';

// PYQ & TDH Research — try the PYQ, then read why the answer is right, the TDH Research around
// it, and answer the practice MCQs written from that research. One question per screen.

const POS_KEY = 'tdh:last';
const remember = (v) => { try { localStorage.setItem(POS_KEY, JSON.stringify(v)); } catch { /* private mode */ } };
const recall = () => { try { return JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch { return null; } };

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export default function TdhResearch() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // { setId, section, index? }

  const load = useCallback(() => getOverview().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  if (open) {
    return (
      <SectionView
        key={`${open.setId}-${open.section}`}
        setId={open.setId}
        number={open.section}
        startIndex={open.index || 0}
        onBack={() => { setOpen(null); load(); }}
        onOpenSection={(section) => setOpen({ setId: open.setId, section })}
      />
    );
  }

  if (!data && !error) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;
  const last = recall();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand">Practice · Read · Revise</p>
        <h1 className="text-3xl sm:text-4xl font-display font-semibold text-text-primary">PYQ &amp; TDH Research</h1>
        <p className="text-[15px] text-text-secondary max-w-2xl leading-7">
          Attempt each previous-year question, then see why the answer is right, the TDH Research around it,
          and practice questions built from that research.
        </p>
      </header>
      {error && <p className="p-3 bg-status-danger-bg text-status-danger-text rounded-xl text-sm font-semibold">{error}</p>}
      {data?.sets.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border-default p-10 text-center text-text-tertiary">Nothing here yet — check back soon.</div>
      )}
      {data?.sets.map((s) => {
        const resume = last && last.setId === s._id && s.sections.find((x) => x.number === last.section);
        return (
          <section key={s._id} className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-display font-semibold text-text-primary">
                  {s.title}
                  {!s.isPublished && <span className="ml-2 align-middle text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-status-warning-bg text-status-warning-text">Draft</span>}
                </h2>
                <p className="text-sm text-text-tertiary mt-0.5">
                  {s.subject} · {s.total} PYQs · {s.done} attempted{s.done ? ` · ${pct(s.correct, s.done)}% correct` : ''}
                </p>
              </div>
              {resume && (
                <button
                  onClick={() => setOpen({ setId: s._id, section: last.section, index: last.index })}
                  className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-text-on-accent text-sm font-bold cursor-pointer"
                >
                  Continue · {resume.title} →
                </button>
              )}
            </div>
            <div className="h-1.5 rounded-full bg-sunken overflow-hidden">
              <div className="h-full bg-brand rounded-full transition-all" style={{ width: `${pct(s.done, s.total)}%` }} />
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {s.sections.map((sec) => (
                <button
                  key={sec.number}
                  onClick={() => setOpen({ setId: s._id, section: sec.number })}
                  className="group text-left bg-surface border border-border-default hover:border-brand rounded-2xl p-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <span className="shrink-0 w-9 h-9 rounded-xl bg-accent-soft-bg text-brand grid place-items-center font-display font-bold">{sec.number}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-text-primary leading-snug group-hover:text-brand">{sec.title}</p>
                      <p className="text-xs text-text-tertiary mt-1">
                        {sec.total} PYQs · {sec.conceptual} conceptual
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 h-1 rounded-full bg-sunken overflow-hidden">
                      <div className="h-full bg-brand rounded-full" style={{ width: `${pct(sec.done, sec.total)}%` }} />
                    </div>
                    <span className="text-[11px] font-bold text-text-tertiary tabular-nums">
                      {sec.done}/{sec.total}{sec.done ? ` · ${pct(sec.correct, sec.done)}%` : ''}
                    </span>
                  </div>
                </button>
              ))}
            </div>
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

function SectionView({ setId, number, startIndex, onBack, onOpenSection }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [currentId, setCurrentId] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSection(setId, number).then((d) => {
      setData(d);
      setCurrentId(d.questions[Math.min(startIndex, d.questions.length - 1)]?._id || null);
    }).catch((e) => setError(e.message));
  }, [setId, number, startIndex]);

  const list = useMemo(() => (data ? data.questions.filter((q) => matches(q, filter) || q._id === currentId) : []), [data, filter, currentId]);
  const idx = Math.max(0, list.findIndex((q) => q._id === currentId));
  const q = list[idx];
  const fullIndex = data ? data.questions.findIndex((x) => x._id === q?._id) : 0;

  useEffect(() => {
    if (q) remember({ setId, section: number, index: fullIndex });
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
      if (e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (/^[a-d]$/i.test(e.key) && q && !q.attempt) pick(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, pick, q]);

  if (error && !data) return <div className="max-w-3xl mx-auto px-4 py-10"><p className="p-3 bg-status-danger-bg text-status-danger-text rounded-xl text-sm">{error}</p></div>;
  if (!data) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;

  const done = data.questions.filter((x) => x.attempt).length;
  const correct = data.questions.filter((x) => x.attempt?.correct).length;
  const nextSection = data.sections.find((s) => s.number > number);

  const restart = async () => {
    if (!window.confirm('Clear your answers in this section and start again?')) return;
    await resetSection(setId, number);
    setData((d) => ({ ...d, questions: d.questions.map((x) => ({ ...x, attempt: null, reveal: undefined })) }));
    setCurrentId(data.questions[0]?._id);
    setFilter('all');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* top bar */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="px-3 py-1.5 rounded-xl border border-border-default bg-surface hover:bg-surface-raised text-sm font-bold text-text-secondary cursor-pointer">← Sections</button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-text-tertiary truncate">{data.set.title} · Section {number}</p>
          <h1 className="font-display text-lg sm:text-xl font-semibold text-text-primary truncate">{data.section.title}</h1>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-text-primary tabular-nums">{done}/{data.questions.length}</p>
          <p className="text-[11px] text-text-tertiary">{done ? `${pct(correct, done)}% correct` : 'attempted'}</p>
        </div>
      </div>

      {/* filters + palette */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const n = data.questions.filter((x) => matches(x, f.key)).length;
            return (
              <button
                key={f.key}
                onClick={() => {
                  setFilter(f.key);
                  const first = data.questions.find((x) => matches(x, f.key));
                  if (first && !matches(q, f.key)) setCurrentId(first._id);
                }}
                className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${filter === f.key ? 'bg-text-primary text-page border-text-primary' : 'bg-surface text-text-secondary border-border-default hover:border-text-tertiary'}`}
              >
                {f.label} <span className="opacity-60">{n}</span>
              </button>
            );
          })}
          {done > 0 && <button onClick={restart} className="ml-auto px-3 py-1 rounded-full text-xs font-bold text-text-tertiary hover:text-status-danger-text cursor-pointer">Start again</button>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {data.questions.map((x, i) => {
            const hidden = !matches(x, filter) && x._id !== currentId;
            const state = !x.attempt ? 'todo' : !x.attempt.picked ? 'seen' : x.attempt.correct ? 'right' : 'wrong';
            const color = {
              todo: 'bg-surface text-text-tertiary border-border-default',
              seen: 'bg-sunken text-text-secondary border-border-default',
              right: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
              wrong: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
            }[state];
            return (
              <button
                key={x._id}
                onClick={() => setCurrentId(x._id)}
                title={`Question ${i + 1}`}
                className={`w-8 h-8 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer ${color} ${x._id === currentId ? 'ring-2 ring-brand ring-offset-1 ring-offset-page' : ''} ${hidden ? 'opacity-25' : ''}`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="p-3 bg-status-danger-bg text-status-danger-text rounded-xl text-sm">{error}</p>}

      {q ? <QuestionCard key={q._id} q={q} position={fullIndex + 1} total={data.questions.length} busy={busy} onPick={pick} /> : (
        <p className="text-center text-text-tertiary py-10">No questions match this filter.</p>
      )}

      {/* nav */}
      <div className="flex items-center justify-between gap-3 pt-2 pb-8">
        <button disabled={idx <= 0} onClick={() => go(-1)} className="px-4 py-2.5 rounded-xl border border-border-default bg-surface hover:bg-surface-raised disabled:opacity-40 text-sm font-bold text-text-secondary cursor-pointer disabled:cursor-default">← Previous</button>
        <span className="hidden sm:block text-[11px] text-text-tertiary">Keys: a–d to answer · ← → to move</span>
        {idx < list.length - 1 ? (
          <button onClick={() => go(1)} className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-text-on-accent text-sm font-bold cursor-pointer">Next →</button>
        ) : nextSection ? (
          <button onClick={() => onOpenSection(nextSection.number)} className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-text-on-accent text-sm font-bold cursor-pointer">Next section: {nextSection.title} →</button>
        ) : (
          <button onClick={onBack} className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-text-on-accent text-sm font-bold cursor-pointer">Done ✓</button>
        )}
      </div>
    </div>
  );
}

function QuestionCard({ q, position, total, busy, onPick }) {
  const r = q.reveal;
  const picked = q.attempt?.picked || '';
  const answerText = r && q.options.find((o) => o.key === r.answer)?.text;

  return (
    <article className="space-y-5">
      {/* the PYQ */}
      <div className="bg-surface border border-border-default rounded-3xl p-5 sm:p-7 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-text-tertiary tabular-nums">Q{position} of {total}</span>
          <span className="px-2 py-0.5 rounded-full bg-sunken text-text-secondary text-[11px] font-bold">{q.examSource || q.year}</span>
          <TypeChip type={q.type} />
        </div>
        <QuestionBody text={q.questionText} lines={q.lines} />
        <Options options={q.options} picked={picked} answer={r?.answer || ''} onPick={onPick} disabled={busy} />
        {!q.attempt && (
          <div className="flex justify-end">
            <button onClick={() => onPick('')} disabled={busy} className="text-xs font-bold text-text-tertiary hover:text-text-secondary cursor-pointer">Skip &amp; show answer</button>
          </div>
        )}
      </div>

      {r && (
        <>
          {/* verdict */}
          <div className={`rounded-2xl px-5 py-4 flex items-start gap-3 ${!picked ? 'bg-sunken' : q.attempt.correct ? 'bg-status-success-bg' : 'bg-status-danger-bg'}`}>
            <span className="text-2xl leading-none">{!picked ? '👀' : q.attempt.correct ? '🎯' : '✍️'}</span>
            <div>
              <p className={`font-bold ${!picked ? 'text-text-primary' : q.attempt.correct ? 'text-status-success-text' : 'text-status-danger-text'}`}>
                {!picked ? 'Answer' : q.attempt.correct ? 'Correct!' : `Not quite — you chose (${picked})`}
              </p>
              <p className="text-[15px] text-text-primary mt-0.5">({r.answer}) {answerText}</p>
            </div>
          </div>

          {/* explanation */}
          {r.explanation.length > 0 && (
            <section className="bg-surface border border-border-default rounded-3xl p-5 sm:p-7">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">Explanation</p>
              {r.title && <h3 className="font-display text-xl sm:text-2xl font-semibold text-text-primary mt-1 mb-5">{r.title}</h3>}
              <Blocks blocks={r.explanation} />
            </section>
          )}

          {/* TDH research */}
          {(r.research.length > 0 || r.note.length > 0) && (
            <section className="relative rounded-3xl border border-teal-200 dark:border-teal-900 bg-gradient-to-b from-teal-50/80 to-surface dark:from-teal-950/30 dark:to-surface p-5 sm:p-7 space-y-5">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-teal-600 text-white grid place-items-center text-sm">📘</span>
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">TDH Research</p>
                  <p className="text-xs text-text-tertiary">Beyond the question — what else to know around it</p>
                </div>
              </div>
              <Blocks blocks={r.research} tone="research" />
              <NoteBox note={r.note} />
            </section>
          )}

          {/* practice */}
          {r.practice.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-brand text-text-on-accent grid place-items-center text-sm">🎯</span>
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand">Practice from TDH Research</p>
                  <p className="text-xs text-text-tertiary">New questions from the research above</p>
                </div>
              </div>
              {r.practice.map((p, i) => <PracticeMcq key={p._id} p={p} index={i} />)}
            </section>
          )}
        </>
      )}
      {!r && <p className="text-center text-xs text-text-tertiary"><Rich text="Answer to unlock the **explanation**, **TDH Research** and **practice questions**." /></p>}
    </article>
  );
}
