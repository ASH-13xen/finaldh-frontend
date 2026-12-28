import { useState, useEffect, useRef, useMemo } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell,
  PieChart, Pie, ScatterChart, Scatter, ReferenceLine
} from 'recharts';
import LoadingSpinner from '../components/LoadingSpinner';
import Icon from '../components/mcq/Icon';
import ReportModal from '../components/mcq/ReportModal';
import { ActionButton, Card, Chip, ErrorBanner, MasteryBar, MasteryLegend, ModeBadge, ToolButton } from '../components/mcq/ui';
import { AbhyasHelpers } from '../components/mcq/AbhyasTools';
import { StepButton } from '../components/today/TodayUI';
import { useToast } from '../components/Toast';
import { mcq, errorMessage, formatDuration, formatDate } from '../lib/mcqApi';
import QuestionBody, { ExplanationPanel, CommunityBars } from '../components/mcq/QuestionBody';
import {
  CutoffCard, PeersCard, SubtopicTable, BreakdownTable, StrategyCard, CommunityDifficultyCard,
  TimeVsOthersCard, OptionHabitsCard, MistakeLogCard, TrendCard, MistakeTagPicker
} from '../components/mcq/ResultExtras';

const BUCKET_COLORS = { Weak: 'var(--color-status-danger-text)', Average: 'var(--color-status-warning-text)', Strong: 'var(--color-status-success-text)', 'Not Attempted': 'var(--color-text-tertiary)' };
const PIE_COLORS = { Correct: 'var(--color-status-success-text)', Wrong: 'var(--color-status-danger-text)', Skipped: 'var(--color-text-tertiary)' };
const QUADRANT_COLORS = { Mastered: 'var(--color-status-success-text)', 'Needs Speed Practice': 'var(--color-status-warning-text)', 'Careless Mistakes': 'var(--color-brand)', 'Needs Concept Clarity': 'var(--color-status-danger-text)' };

const axisProps = { stroke: 'var(--color-text-tertiary)', fontSize: 12 };

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-surface-raised border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary shadow-xl">
      {label !== undefined && <p className="font-bold mb-1">{label}</p>}
      {payload.map((p, i) => <p key={i} style={{ color: p.color }}>{p.name}: {p.value}</p>)}
    </div>
  );
};

function StatCard({ label, value, sub, tone }) {
  const color = { good: 'text-status-success-text', bad: 'text-status-danger-text', brand: 'text-brand', muted: 'text-text-tertiary' }[tone] || 'text-text-primary';
  return (
    <div className="bg-sunken border border-border-default rounded-xl p-4">
      <p className={`text-2xl md:text-3xl font-extrabold leading-none ${color}`}>{value}</p>
      <p className="text-sm text-text-secondary font-semibold mt-2">{label}</p>
      {sub && <p className="text-xs text-text-tertiary mt-0.5">{sub}</p>}
    </div>
  );
}

function Note({ children }) {
  return <p className="text-sm text-text-secondary bg-sunken border border-border-default rounded-xl p-3.5 mb-4 leading-relaxed">{children}</p>;
}

// Collapsible section used for the analytics area
function Disclosure({ title, subtitle, open, onToggle, children, id }) {
  return (
    <section id={id} className="bg-surface border border-border-default rounded-2xl">
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-4 p-5 md:p-6 text-left cursor-pointer">
        <span>
          <span className="block text-lg font-extrabold text-text-primary">{title}</span>
          {subtitle && <span className="block text-sm text-text-tertiary mt-0.5">{subtitle}</span>}
        </span>
        <Icon name="chevronDown" className={`w-6 h-6 text-text-tertiary transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-5 md:px-6 pb-6 flex flex-col gap-5 border-t border-border-default pt-5">{children}</div>}
    </section>
  );
}

const MASTERY_TONE = { Mastered: 'success', 'Getting there': 'info', Learning: 'warning', 'Not started': 'neutral' };
const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// The report made for an Abhyas practice session: first time vs revision, what was mastered, every subtopic
// touched and when the questions come back. (Marks, negative marking and exam strategy are left out.)
function PracticeReport({ practice }) {
  const { firstTime, revisionPlan, subtopics, masteredNow } = practice;
  return (
    <Card title="Your practice report" subtitle="How this session moved your preparation.">
      <div className="flex flex-col gap-5">
        {masteredNow.length > 0 && (
          <div className="rounded-xl bg-status-success-bg border border-status-success-text/40 px-4 py-3 flex items-start gap-2.5">
            <Icon name="star" className="w-5 h-5 text-status-success-text mt-0.5 shrink-0" />
            <p className="text-sm text-text-primary"><b className="text-status-success-text">Mastered in this session:</b> {masteredNow.join(', ')}. These come back less often now; keep them right when they do.</p>
          </div>
        )}

        {firstTime && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StatCard label="First time" value={firstTime.first.count ? `${firstTime.first.correct}/${firstTime.first.count}` : '—'} sub={firstTime.first.count ? `${pctOf(firstTime.first.correct, firstTime.first.count)}% right on questions new to you` : 'no new questions in this session'} tone="brand" />
            <StatCard label="Revision" value={firstTime.revision.count ? `${firstTime.revision.correct}/${firstTime.revision.count}` : '—'} sub={firstTime.revision.count ? `${pctOf(firstTime.revision.correct, firstTime.revision.count)}% right on questions you had seen before` : 'no revision questions this time'} tone={firstTime.revision.count && firstTime.revision.correct === firstTime.revision.count ? 'good' : undefined} />
          </div>
        )}

        {subtopics.length > 0 && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">Subtopics in this session, where they stand now</p>
              <MasteryLegend />
            </div>
            <ul className="divide-y divide-border-subtle">
              {subtopics.map((s) => (
                <li key={`${s.topic}|${s.subtopic}`} className="py-2.5 grid grid-cols-1 sm:grid-cols-[1fr_14rem] gap-2 sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-text-primary truncate">{s.subtopic}</p>
                    <p className="text-xs text-text-tertiary truncate">{s.topic} · {s.seen}/{s.questions} practised · {s.mastered} locked in{s.accuracy != null ? ` · ${s.accuracy}% right` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <MasteryBar seen={s.seen} mastered={s.mastered} total={s.questions} size="sm" />
                    <Chip tone={MASTERY_TONE[s.level]} className="whitespace-nowrap">{s.level}</Chip>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {revisionPlan.length > 0 && (
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">When these questions come back for revision</p>
            <div className="flex flex-wrap gap-2">
              {revisionPlan.map((b) => (
                <span key={b.key} className="inline-flex items-center gap-2 rounded-xl border border-border-default bg-sunken px-3 py-2 text-sm">
                  <Icon name="repeat" className="w-4 h-4 text-brand" /><b className="text-text-primary">{b.count}</b><span className="text-text-secondary">{b.label.toLowerCase()}</span>
                </span>
              ))}
            </div>
            <p className="text-xs text-text-tertiary mt-2">Wrong answers return tomorrow. Right ones return later each time you get them right again: that spacing is what makes them stick.</p>
          </div>
        )}
      </div>
    </Card>
  );
}

function ReviewCard({ q, flagged, onFlag, onReport, onTagMistake, abhyas, subject, onNote, onSimpler, onStartSession }) {
  const status = q.isCorrect === true ? 'correct' : q.isCorrect === false ? 'wrong' : 'skipped';
  const [showExplanation, setShowExplanation] = useState(status !== 'correct'); // open by default where there is something to learn
  const frame = { correct: 'border-status-success-text/40', wrong: 'border-status-danger-text/40', skipped: 'border-border-default' }[status];

  return (
    <article className={`bg-surface border-2 rounded-2xl p-5 flex flex-col gap-4 ${frame}`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-text-primary">Question {q.order}</span>
          {status === 'correct' && <Chip tone="success"><Icon name="check" className="w-3 h-3" /> Correct{abhyas ? '' : ` +${q.marksAwarded}`}</Chip>}
          {status === 'wrong' && <Chip tone="danger"><Icon name="x" className="w-3 h-3" /> Wrong{abhyas ? '' : ` ${q.marksAwarded}`}</Chip>}
          {status === 'skipped' && <Chip>Skipped</Chip>}
          <Chip>{q.difficulty}</Chip>
          <Chip><Icon name="clock" className="w-3 h-3" /> {formatDuration(q.timeSpentSeconds)}</Chip>
        </div>
        <div className="flex gap-2">
          <ToolButton icon="bookmark" label={abhyas ? (flagged ? 'Bookmarked' : 'Bookmark') : (flagged ? 'Flagged' : 'Flag')} active={flagged} onClick={onFlag} hint={abhyas ? 'Keep it in your Bookmarks to practise again later' : 'Save to your Flagged list to practise again later'} />
          <ToolButton icon="alert" label={q.reported ? 'Reported' : 'Report'} active={q.reported} activeTone="danger" onClick={onReport} hint="Tell us if this question or answer is wrong" />
        </div>
      </header>

      <QuestionBody q={{ ...q, topic: q.tags?.[0]?.section, subtopic: q.tags?.[0]?.title }} size="md" showMeta />

      <div className="flex flex-col gap-2">
        {q.options.map((opt) => {
          const isCorrect = opt.label === q.correctOption;
          const isPick = opt.label === q.selectedOption;
          const struck = !isCorrect && !isPick && (q.eliminated || []).includes(opt.label);
          let cls = `border-border-default text-text-secondary ${struck ? 'opacity-60' : ''}`;
          if (isCorrect) cls = 'border-status-success-text/60 bg-status-success-bg text-text-primary';
          else if (isPick) cls = 'border-status-danger-text/60 bg-status-danger-bg text-text-primary';
          return (
            <div key={opt.label} className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-base leading-relaxed ${cls}`}>
              <span className={`shrink-0 w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-extrabold ${isCorrect ? 'bg-status-success-text border-status-success-text text-white' : isPick ? 'bg-status-danger-text border-status-danger-text text-white' : 'border-border-default text-text-tertiary'}`}>{opt.label}</span>
              <span className={`flex-1 pt-0.5 ${struck ? 'line-through decoration-2' : ''}`}>{opt.text}</span>
              {struck && <span className="text-xs font-bold text-text-tertiary pt-1">struck out</span>}
              {isCorrect && <span className="text-xs font-extrabold uppercase text-status-success-text pt-1">Correct answer</span>}
              {isPick && !isCorrect && <span className="text-xs font-extrabold uppercase text-status-danger-text pt-1">Your answer</span>}
            </div>
          );
        })}
      </div>

      <div>
        <button onClick={() => setShowExplanation((v) => !v)} aria-expanded={showExplanation} className="flex items-center gap-1.5 text-sm font-bold text-brand cursor-pointer">
          <Icon name="chevronDown" className={`w-4 h-4 transition-transform ${showExplanation ? 'rotate-180' : ''}`} />
          {showExplanation ? 'Hide explanation' : 'Show explanation'}
        </button>
        {showExplanation && (
          <div className="mt-2.5 flex flex-col gap-3">
            <CommunityBars community={q.community} options={q.options} correctOption={q.correctOption} selectedOption={q.selectedOption} />
            <ExplanationPanel explanation={q.explanation} verified={q.verified} alsoAsked={q.alsoAsked} examSource={q.sourceLabel || q.examSource} />
            {abhyas && (
              <AbhyasHelpers
                questionId={q.questionId} subject={subject} note={q.note} simpler={q.simpler}
                onNote={(t) => onNote(q.questionId, t)} onSimpler={(t) => onSimpler(q.questionId, t)}
                onStart={onStartSession} leaveNote={null}
              />
            )}
          </div>
        )}
        {abhyas && !showExplanation && q.note && <p className="mt-2 text-xs text-text-tertiary flex items-center gap-1.5"><Icon name="notepad" className="w-3.5 h-3.5 text-brand" /> You have a note on this question.</p>}
      </div>

      {status === 'wrong' && <MistakeTagPicker value={q.mistakeTag} onChange={(tag) => onTagMistake(q, tag)} />}
      {q.questionType && !q.format && <div className="flex flex-wrap gap-1.5"><Chip className="capitalize">{q.questionType}</Chip></div>}
    </article>
  );
}

export default function McqAnalyzer({ attemptId, onBack, onViewHistory, onPracticeMistakes, onOpenFlagged, onStartSession }) {
  const toast = useToast();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewFilter, setReviewFilter] = useState('All');
  const [analyticsOpen, setAnalyticsOpen] = useState({});
  const [flagOverrides, setFlagOverrides] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [reportedIds, setReportedIds] = useState(() => new Set());
  const [mistakeOverrides, setMistakeOverrides] = useState({});
  const [noteOverrides, setNoteOverrides] = useState({});
  const [simplerOverrides, setSimplerOverrides] = useState({});
  const reviewRef = useRef(null);
  const fullRef = useRef(null);
  const [fullOpen, setFullOpen] = useState(false); // practice: "See the full report"
  const [starting, setStarting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await mcq(`/attempts/${attemptId}/result`);
        if (!cancelled) setResult(data);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err, 'Failed to load result.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [attemptId, reloadKey]);
  const retry = () => { setLoading(true); setError(''); setReloadKey((k) => k + 1); };

  const review = useMemo(() => (result?.questionReview || []).map((q) => ({
    ...q,
    flagged: flagOverrides[q.questionId] ?? q.flagged,
    reported: q.reported || reportedIds.has(q.questionId),
    mistakeTag: q.order in mistakeOverrides ? mistakeOverrides[q.order] : q.mistakeTag,
    note: q.questionId in noteOverrides ? noteOverrides[q.questionId] : q.note,
    simpler: simplerOverrides[q.questionId] || q.simpler
  })), [result, flagOverrides, reportedIds, mistakeOverrides, noteOverrides, simplerOverrides]);

  const backLabel = ['bank', 'mastery'].includes(result?.source) ? 'Back to Abhyas' : 'Back to tests';

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-73px)] bg-page">
        <LoadingSpinner text="Crunching your performance data..." />
      </div>
    );
  }
  if (error || !result) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 flex flex-col gap-4">
        <ErrorBanner onRetry={retry}>{error || 'No result found.'}</ErrorBanner>
        <ActionButton tone="secondary" icon="arrowLeft" onClick={onBack}>{backLabel}</ActionButton>
      </div>
    );
  }

  const {
    summary, topicBreakdown, weakTopics, difficultyBreakdown, questionTypeBreakdown, timeAnalysis, timeSlotBreakdown,
    quadrantAnalysis, negativeMarkingImpact, bonusInsights, confidenceBreakdown, confidenceImpact,
    decisionIntelligenceIndex, narrativeInsights, personalizedInsights, rank, mode, source, isRanked, attempts,
    subtopicBreakdown, communityDifficulty, attemptStrategy, formatBreakdown, sourceBreakdown, yearBreakdown,
    timeVsCommunity, optionHabits, peers, cutoff, trend
  } = result;

  const practice = mode === 'practice';
  // An Abhyas session: a practice report instead of marks, negative marking and exam strategy
  const abhyas = !!result.practice;
  const attempted = summary.totalCorrect + summary.totalWrong;
  const total = review.length;
  const hasConfidenceData = confidenceBreakdown && (confidenceBreakdown.sure.total + confidenceBreakdown.elimination.total + confidenceBreakdown.guess.total) > 0;
  const hasTimeSlotData = timeSlotBreakdown && timeSlotBreakdown.some((s) => s.attempted + s.unattempted > 0);

  const verdict = attempted === 0
    ? { text: 'You did not answer any questions in this attempt.', tone: 'muted' }
    : summary.accuracyPercent >= 75 ? { text: 'Excellent work — you are strong here.', tone: 'good' }
      : summary.accuracyPercent >= 50 ? { text: 'A solid start — a little more practice will lift this.', tone: 'brand' }
        : { text: 'This topic needs more work — the review below shows exactly where.', tone: 'bad' };

  const pieData = [
    { name: 'Correct', value: summary.totalCorrect },
    { name: 'Wrong', value: summary.totalWrong },
    { name: 'Skipped', value: summary.totalUnattempted }
  ];
  const negMarkingData = [
    { name: 'Your score', value: negativeMarkingImpact.actualScore },
    { name: 'If wrong skipped', value: negativeMarkingImpact.scoreIfWrongWereSkipped },
    { name: 'If skipped guessed', value: negativeMarkingImpact.expectedIfUnattemptedWereGuessedRandomly }
  ];

  const FILTERS = [
    ['All', total],
    ['Wrong', review.filter((q) => q.isCorrect === false).length],
    ['Correct', review.filter((q) => q.isCorrect === true).length],
    ['Skipped', review.filter((q) => q.selectedOption === null).length],
    ['Marked', review.filter((q) => q.status === 'marked-for-review' || q.status === 'answered-marked-for-review').length],
    ['Flagged', review.filter((q) => q.flagged).length]
  ];
  const filteredReview = review.filter((q) => {
    if (reviewFilter === 'Wrong') return q.isCorrect === false;
    if (reviewFilter === 'Correct') return q.isCorrect === true;
    if (reviewFilter === 'Skipped') return q.selectedOption === null;
    if (reviewFilter === 'Marked') return q.status === 'marked-for-review' || q.status === 'answered-marked-for-review';
    if (reviewFilter === 'Flagged') return q.flagged;
    return true;
  });

  const showMistakes = () => {
    setReviewFilter('Wrong');
    reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Abhyas: start a new session on some of this session's questions (mistakes, similar ones)
  const practiseAgain = async (qs, label) => {
    if (starting) return;
    setStarting(true);
    try {
      const d = await mcq('/practice/start', { method: 'POST', body: { subject: result.subject, questionIds: qs.map((q) => q.questionId), label } });
      onStartSession?.(d.attemptId);
    } catch (err) {
      toast.error(errorMessage(err));
      setStarting(false);
    }
  };
  // Abhyas: the next new questions in the same topic or subtopic
  const keepGoing = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const sc = result.scope || {};
      const d = await mcq('/practice/start', { method: 'POST', body: { subject: result.subject, topic: sc.topic || undefined, subtopic: sc.subtopic || undefined, which: 'new', count: Math.max(5, Math.min(100, total)) } });
      onStartSession?.(d.attemptId);
    } catch (err) {
      toast.error(errorMessage(err));
      setStarting(false);
    }
  };

  const toggleFlag = async (q) => {
    const was = q.flagged;
    setFlagOverrides((prev) => ({ ...prev, [q.questionId]: !was }));
    try {
      await mcq(`/flags/${q.questionId}`, { method: was ? 'DELETE' : 'PUT', body: was ? undefined : {} });
      if (abhyas) toast.success(was ? 'Bookmark removed.' : 'Bookmarked. Find it under Bookmarks on the Abhyas page.', 2200);
      else toast.success(was ? 'Removed from your Flagged list.' : 'Saved to your Flagged list.', 2200);
    } catch (err) {
      setFlagOverrides((prev) => ({ ...prev, [q.questionId]: was }));
      toast.error(errorMessage(err));
    }
  };

  const tagMistake = async (q, tag) => {
    const before = q.mistakeTag;
    setMistakeOverrides((prev) => ({ ...prev, [q.order]: tag }));
    try {
      await mcq(`/attempts/${attemptId}/responses/${q.order}/mistake`, { method: 'PATCH', body: { tag } });
    } catch (err) {
      setMistakeOverrides((prev) => ({ ...prev, [q.order]: before }));
      toast.error(errorMessage(err));
    }
  };
  // Mistake log counts follow the tagging done on this page.
  const mistakeLog = { concept: 0, silly: 0, guess: 0, time: 0, misread: 0, untagged: 0 };
  review.forEach((q) => { if (q.isCorrect === false) mistakeLog[q.mistakeTag && mistakeLog[q.mistakeTag] !== undefined ? q.mistakeTag : 'untagged'] += 1; });

  const SECTION_KEYS = ['topics', 'sources', 'time', 'decisions', 'others', 'more'];
  const toggleSection = (key) => setAnalyticsOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  const allOpen = SECTION_KEYS.every((k) => analyticsOpen[k]);
  const goToQuestion = (order) => {
    setReviewFilter('All');
    setTimeout(() => document.getElementById(`review-q-${order}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  const reviewSection = (
    <>
        {/* 3. Question review */}
        <section ref={reviewRef} className="flex flex-col gap-4 scroll-mt-32" aria-label="Question review">
          <div>
            <h2 className="text-xl font-display font-extrabold text-text-primary">{practice ? 'Your answers' : 'Question-by-question review'}</h2>
            <p className="text-sm text-text-tertiary mt-0.5">{practice ? 'Every question with its explanation. Bookmark anything you want to practise again.' : 'Read every explanation — this is where most of the learning happens. Flag anything you want to practise again.'}</p>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Review filter">
            {FILTERS.map(([f, n]) => (
              <button
                key={f}
                role="tab"
                aria-selected={reviewFilter === f}
                onClick={() => setReviewFilter(f)}
                className={`px-4 py-2 rounded-full text-sm font-bold cursor-pointer transition-all ${reviewFilter === f ? 'bg-brand text-text-on-accent' : 'bg-surface border border-border-default text-text-secondary hover:border-text-tertiary'}`}
              >
                {f === 'Flagged' && abhyas ? 'Bookmarked' : f} <span className="opacity-70">({n})</span>
              </button>
            ))}
          </div>
          {filteredReview.length === 0 ? (
            <div className="bg-surface border border-dashed border-border-default rounded-2xl py-12 text-center text-text-tertiary text-base">No questions in this view.</div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredReview.map((q) => (
                <div key={q.order} id={`review-q-${q.order}`} className="scroll-mt-32">
                  <ReviewCard
                    q={q} flagged={q.flagged} onFlag={() => toggleFlag(q)} onReport={() => setReportTarget(q)} onTagMistake={tagMistake}
                    abhyas={abhyas} subject={result.subject}
                    onNote={(id, t) => setNoteOverrides((o) => ({ ...o, [id]: t }))}
                    onSimpler={(id, t) => setSimplerOverrides((o) => ({ ...o, [id]: t }))}
                    onStartSession={onStartSession}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
    </>
  );
  const analyticsSection = (
    <>
        {/* 4. Detailed analytics, tucked away so the page above stays simple */}
        <div className="flex items-center justify-between gap-3 mt-2">
          <div>
            <h2 className="text-xl font-display font-extrabold text-text-primary">Detailed analytics</h2>
            <p className="text-sm text-text-tertiary mt-0.5">Charts and insights for going deeper. Open only what you need.</p>
          </div>
          <ActionButton tone="ghost" size="sm" onClick={() => setAnalyticsOpen(allOpen ? {} : Object.fromEntries(SECTION_KEYS.map((k) => [k, true])))}>{allOpen ? 'Collapse all' : 'Expand all'}</ActionButton>
        </div>

        <Disclosure id="topics" title="Topics & difficulty" subtitle="Which subjects you are strong in, and how you handle easy vs hard questions." open={!!analyticsOpen.topics} onToggle={() => toggleSection('topics')}>
          <Card title="Topic-wise accuracy" subtitle="Weakest topics first. Red bars are where extra practice pays off most.">
            <div style={{ height: Math.max(220, topicBreakdown.length * 44) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicBreakdown} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} {...axisProps} />
                  <YAxis type="category" dataKey="topic" width={170} {...axisProps} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="accuracy" name="Accuracy %" radius={[0, 4, 4, 0]}>
                    {topicBreakdown.map((e) => <Cell key={e.topic} fill={BUCKET_COLORS[e.bucket]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          {subtopicBreakdown?.length > 0 && (
            <Card title="Subtopic drill-down" subtitle="The same result one level deeper, weakest first. Practise these in Abhyas.">
              <SubtopicTable rows={subtopicBreakdown} />
            </Card>
          )}
          <Card title="Difficulty-wise accuracy" subtitle="Do you slip on easy questions, or struggle only with hard ones?">
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={difficultyBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                  <XAxis dataKey="difficulty" {...axisProps} />
                  <YAxis domain={[0, 100]} {...axisProps} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="var(--color-brand)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          {/* only meaningful for the older, hand-tagged questions (Word-file questions have no such tag) */}
          {questionTypeBreakdown && questionTypeBreakdown.length > 0 && !review.every((q) => q.format) && (
            <Card title="Conceptual vs factual" subtitle="Is understanding or memorised recall the bigger gap?">
              <div className="grid grid-cols-2 gap-3">
                {questionTypeBreakdown.map((qt) => (
                  <StatCard key={qt.questionType} label={`${qt.questionType[0].toUpperCase()}${qt.questionType.slice(1)}`} value={qt.accuracy === null ? '—' : `${qt.accuracy}%`} sub={`${qt.correct}/${qt.attempted} correct${qt.unattempted ? `, ${qt.unattempted} skipped` : ''}`} />
                ))}
              </div>
            </Card>
          )}
        </Disclosure>

        <Disclosure id="sources" title="Question types, exams & years" subtitle="Statement questions vs match-the-pairs, UPSC CSE vs other exams, old vs recent papers." open={!!analyticsOpen.sources} onToggle={() => toggleSection('sources')}>
          {formatBreakdown?.length > 0 && <Card title="By question type" subtitle={abhyas ? 'Which UPSC question shapes you get wrong most.' : 'Which UPSC question shapes cost you marks.'}><BreakdownTable rows={formatBreakdown} labelKey="label" header="Type" /></Card>}
          {sourceBreakdown?.length > 0 && <Card title="By exam" subtitle="Where each question was originally asked."><BreakdownTable rows={sourceBreakdown} labelKey="exam" header="Exam" /></Card>}
          {yearBreakdown?.length > 0 && <Card title="By year" subtitle="Are older or recent papers harder for you?"><BreakdownTable rows={yearBreakdown} labelKey="years" header="Years" /></Card>}
          {!formatBreakdown?.length && !sourceBreakdown?.length && !yearBreakdown?.length && <p className="text-sm text-text-tertiary">This test's questions were added before question types and sources were recorded.</p>}
        </Disclosure>

        <Disclosure id="time" title="Time & pace" subtitle="Where your time went, and whether speed affected accuracy." open={!!analyticsOpen.time} onToggle={() => toggleSection('time')}>
          <Card title="Time per question" subtitle={`Ideal pace is about ${Math.round(timeAnalysis.idealTimePerQuestion)}s per question. Amber = rushed and wrong, red = spent far too long.`}>
            {narrativeInsights?.timePressureNote && <Note>{narrativeInsights.timePressureNote}</Note>}
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ left: 10, right: 20, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                  <XAxis type="number" dataKey="order" name="Question" {...axisProps} />
                  <YAxis type="number" dataKey="timeSpentSeconds" name="Seconds" {...axisProps} />
                  <ReferenceLine y={timeAnalysis.idealTimePerQuestion} stroke="var(--color-brand)" strokeDasharray="4 4" label={{ value: 'Ideal', fill: 'var(--color-brand)', fontSize: 12, position: 'right' }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Scatter data={timeAnalysis.perQuestion} fill="var(--color-text-tertiary)">
                    {timeAnalysis.perQuestion.map((d) => (
                      <Cell key={d.order} fill={d.tooFast ? 'var(--color-status-warning-text)' : d.tooSlow ? 'var(--color-status-danger-text)' : (d.isCorrect ? 'var(--color-status-success-text)' : 'var(--color-text-tertiary)')} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="grid md:grid-cols-2 gap-3 mt-4 text-sm">
              <div className="p-3.5 bg-status-warning-bg border border-status-warning-text/30 rounded-xl"><b className="text-status-warning-text">Rushed &amp; wrong: </b><span className="text-text-secondary">{timeAnalysis.rushedWrongQuestions.length === 0 ? 'None' : timeAnalysis.rushedWrongQuestions.map((o) => `Q${o}`).join(', ')}</span></div>
              <div className="p-3.5 bg-status-danger-bg border border-status-danger-text/30 rounded-xl"><b className="text-status-danger-text">Time sinks: </b><span className="text-text-secondary">{timeAnalysis.timeSinkQuestions.length === 0 ? 'None' : timeAnalysis.timeSinkQuestions.map((o) => `Q${o}`).join(', ')}</span></div>
            </div>
          </Card>
          {timeVsCommunity?.available && <TimeVsOthersCard data={timeVsCommunity} onGo={goToQuestion} />}
          {hasTimeSlotData && !abhyas && (
            <Card title="Performance over time" subtitle="Accuracy across the four quarters of the exam — spot fatigue or a slow start.">
              {narrativeInsights?.fatigueNote && <Note>{narrativeInsights.fatigueNote}</Note>}
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={timeSlotBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                    <XAxis dataKey="slot" {...axisProps} />
                    <YAxis domain={[0, 100]} {...axisProps} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="accuracy" name="Accuracy %" fill="var(--color-brand)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
          <Card title="Speed vs accuracy by topic" subtitle="Fast and accurate (top-left) is the goal for every topic.">
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ left: 10, right: 20, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                  <XAxis type="number" dataKey="avgTimeSpent" name="Avg time (s)" {...axisProps} />
                  <YAxis type="number" dataKey="accuracy" name="Accuracy %" domain={[0, 100]} {...axisProps} />
                  <ReferenceLine y={50} stroke="var(--color-border-default)" strokeDasharray="4 4" />
                  <Tooltip content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-surface-raised border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary shadow-xl">
                        <p className="font-bold">{d.topic}</p>
                        <p>Accuracy: {d.accuracy}%</p>
                        <p>Avg time: {d.avgTimeSpent}s</p>
                        <p style={{ color: QUADRANT_COLORS[d.bucket] }}>{d.bucket}</p>
                      </div>
                    );
                  }} />
                  <Scatter data={quadrantAnalysis} fill="var(--color-brand)">
                    {quadrantAnalysis.map((d) => <Cell key={d.topic} fill={QUADRANT_COLORS[d.bucket]} />)}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-4 mt-3 text-xs font-semibold">
              {Object.entries(QUADRANT_COLORS).map(([label, color]) => (
                <span key={label} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full" style={{ background: color }} />{label}</span>
              ))}
            </div>
          </Card>
        </Disclosure>

        <Disclosure id="decisions" title={abhyas ? 'Confidence' : 'Decisions & risk'} subtitle={abhyas ? 'How well your confidence matched what was right.' : 'Negative marking, and how well your confidence matched reality.'} open={!!analyticsOpen.decisions} onToggle={() => toggleSection('decisions')}>
          {!abhyas && attemptStrategy && <StrategyCard strategy={attemptStrategy} />}
          {!abhyas && <Card title="Negative marking impact" subtitle="What wrong answers cost you.">
            <p className="text-base text-text-secondary mb-4 leading-relaxed">
              You lost <b className="text-status-danger-text">{negativeMarkingImpact.marksLostToNegativeMarking} marks</b> to {negativeMarkingImpact.totalWrong} wrong answer(s). Skipping those instead would have scored <b className="text-status-success-text">{negativeMarkingImpact.scoreIfWrongWereSkipped}</b>.
            </p>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={negMarkingData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                  <XAxis dataKey="name" {...axisProps} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="value" name="Marks" fill="var(--color-brand)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-text-tertiary mt-2">“If skipped guessed” is a statistical projection of random guessing (25% chance with 4 options) — not a recommendation to guess.</p>
          </Card>}

          <Card title="Decision confidence" subtitle="How your self-rated confidence lined up with what was actually correct.">
            {hasConfidenceData ? (
              <>
                <div className="grid md:grid-cols-3 gap-3">
                  <StatCard label="100% sure" value={`${confidenceBreakdown.sure.correct}/${confidenceBreakdown.sure.total}`} tone="good" />
                  <StatCard label="Eliminated options" value={`${confidenceBreakdown.elimination.correct}/${confidenceBreakdown.elimination.total}`} />
                  <StatCard label="Just a guess" value={`${confidenceBreakdown.guess.correct}/${confidenceBreakdown.guess.total}`} />
                </div>
                {!abhyas && confidenceImpact && confidenceImpact.elimination.count > 0 && (
                  <div className="grid md:grid-cols-3 gap-3 mt-3">
                    {['sure', 'elimination', 'guess'].map((tag) => confidenceImpact[tag].count > 0 && (
                      <p key={tag} className="text-xs text-text-tertiary text-center">vs random guessing: <b className={confidenceImpact[tag].marksGainedVsRandomGuessing >= 0 ? 'text-status-success-text' : 'text-status-danger-text'}>{confidenceImpact[tag].marksGainedVsRandomGuessing >= 0 ? '+' : ''}{confidenceImpact[tag].marksGainedVsRandomGuessing} marks</b></p>
                    ))}
                  </div>
                )}
                {narrativeInsights?.confidenceInsight && <div className="mt-4"><Note>{narrativeInsights.confidenceInsight}</Note></div>}
              </>
            ) : (
              <p className="text-sm text-text-tertiary">You did not rate your confidence on any question in this attempt. Try the “How sure are you?” buttons next time.</p>
            )}
          </Card>

          {!abhyas && (
            <Card title="Decision Intelligence Index" subtitle="A calibration score for how well your confidence and risk-taking matched reality.">
              <div className="flex flex-col md:flex-row items-center gap-6">
                <div className="text-center shrink-0">
                  <p className="text-5xl font-extrabold text-brand">{decisionIntelligenceIndex.score}</p>
                  <p className="text-xs text-text-tertiary font-bold uppercase mt-1">out of 100</p>
                </div>
                <p className="text-base text-text-secondary leading-relaxed">{decisionIntelligenceIndex.insight}</p>
              </div>
            </Card>
          )}
        </Disclosure>

        <Disclosure id="others" title="Compared with other students" subtitle="Questions most students got right that you missed, and the hard ones you cracked." open={!!analyticsOpen.others} onToggle={() => toggleSection('others')}>
          <CommunityDifficultyCard data={communityDifficulty} onGo={goToQuestion} />
          {optionHabits?.available && <OptionHabitsCard data={optionHabits} />}
        </Disclosure>

        <Disclosure id="more" title="Mistake log, trend & insights" subtitle={abhyas ? 'Why you got questions wrong (tag your mistakes in the review), your recent sessions, and call-outs.' : 'Why you lost marks (tag your mistakes in the review), your recent attempts, and call-outs.'} open={!!analyticsOpen.more} onToggle={() => toggleSection('more')}>
          {summary.totalWrong > 0 && <MistakeLogCard log={mistakeLog} onTag={showMistakes} />}
          {trend?.length > 1 && <TrendCard trend={trend} />}
          {personalizedInsights && personalizedInsights.length > 0 && (
            <ul className="space-y-2">
              {personalizedInsights.map((insight, i) => (
                <li key={i} className="text-base text-text-secondary bg-sunken border border-border-default rounded-xl p-3.5 flex gap-2.5"><span className="text-brand font-bold">→</span><span>{insight}</span></li>
              ))}
            </ul>
          )}
          <div className="grid md:grid-cols-2 gap-3 text-sm text-text-secondary">
            <div className="p-4 bg-sunken border border-border-default rounded-xl">
              <b className="text-text-primary">Marked-for-review follow-through: </b>
              {bonusInsights.markedFollowThrough.totalMarked === 0 ? 'You did not mark any questions for review.' : `${bonusInsights.markedFollowThrough.changedBeforeSubmit}/${bonusInsights.markedFollowThrough.totalMarked} marked questions were revised before submitting.`}
            </div>
            <div className="p-4 bg-sunken border border-border-default rounded-xl">
              <b className="text-text-primary">Changing your mind: </b>
              {bonusInsights.indecisiveQuestions.length === 0 ? 'No repeated answer changes that ended up wrong.' : `Q${bonusInsights.indecisiveQuestions.join(', Q')} were changed several times and still ended up wrong.`}
            </div>
          </div>
          {narrativeInsights?.attemptProfileNote && <Note>{narrativeInsights.attemptProfileNote}</Note>}
        </Disclosure>
    </>
  );
  const reportModal = (
    <>
        {reportTarget && (
          <ReportModal
            question={{ _id: reportTarget.questionId, order: reportTarget.order, questionText: reportTarget.questionText }}
            attemptId={attemptId}
            onClose={() => setReportTarget(null)}
            onSubmitted={() => setReportedIds((prev) => new Set(prev).add(reportTarget.questionId))}
          />
        )}
    </>
  );

  // ---------- practice sessions (Abhyas): a short summary, your answers, and the full report on request ----------
  if (practice) {
    const pr = result.practice;
    const wrongQs = review.filter((q) => q.isCorrect === false);
    const trendAt = (trend || []).findIndex((t) => t.current);
    const prev = trendAt > 0 ? trend[trendAt - 1] : null;
    const diff = attempted && prev?.accuracy != null ? Math.round(summary.accuracyPercent - prev.accuracy) : null;
    const prevPct = prev?.accuracy != null ? Math.round(prev.accuracy) : null;
    let compare = '';
    if (diff != null) compare = diff >= 5 ? `Better than your last session (${prevPct}%).` : diff <= -5 ? `Lower than your last session (${prevPct}%).` : 'About the same as your last session.';
    const headline = attempted === 0 ? 'No answers this time.' : `${summary.totalCorrect} of ${attempted} right.`;
    const leftOut = summary.totalUnattempted;

    // Topic progress: how much of the subtopic(s) in this session the student has now seen
    const subs = pr?.subtopics || [];
    const seenSum = subs.reduce((n, x) => n + (x.seen || 0), 0);
    const qSum = subs.reduce((n, x) => n + (x.questions || 0), 0);

    // "One thing to fix": where most mistakes were
    const bySub = {};
    wrongQs.forEach((q) => { const k = q.tags?.[0]?.title || q.tags?.[0]?.section || 'this session'; bySub[k] = (bySub[k] || 0) + 1; });
    const [topSub, topN] = Object.entries(bySub).sort((a, b) => b[1] - a[1])[0] || [];
    let fixText = '';
    if (wrongQs.length === 1) fixText = `Your one mistake was in ${topSub}.`;
    else if (wrongQs.length > 1 && topN === wrongQs.length) fixText = `All ${wrongQs.length} of your mistakes were in ${topSub}.`;
    else if (wrongQs.length > 1 && topN >= 2) fixText = `${topN} of your ${wrongQs.length} mistakes were in ${topSub}.`;
    else if (wrongQs.length > 1) fixText = `Your ${wrongQs.length} mistakes were spread over ${Object.keys(bySub).length} subtopics.`;
    if (fixText && abhyas) fixText += ' They are saved in your mistakes and come back tomorrow.';

    const canKeepGoing = abhyas && wrongQs.length === 0 && (result.scope?.topic || result.scope?.subtopic) && result.scope?.which !== 'all';
    const openFull = () => {
      setFullOpen(true);
      setTimeout(() => fullRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
    };
    const showAll = () => {
      setReviewFilter('All');
      reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const tile = 'min-w-0 p-3 sm:p-4 rounded-[14px] bg-sunken';
    const crumbs = [abhyas ? 'Abhyas' : 'Practice', result.subject && result.subject !== 'Mixed' ? result.subject : null, result.submittedAt ? formatDate(result.submittedAt) : null].filter(Boolean).join(' · ');

    return (
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-10 flex flex-col gap-6">
        <div>
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-bold text-text-secondary hover:text-brand mb-3 cursor-pointer">
            <Icon name="arrowLeft" className="w-4 h-4" /> {backLabel}
          </button>
          <p className="text-sm font-semibold text-text-secondary">{crumbs}</p>
          <h1 className="mt-1 text-[26px] md:text-[34px] leading-tight font-display font-bold text-text-primary break-words">{result.testTitle}</h1>
        </div>

        <section className="bg-surface border border-border-default rounded-[20px] p-5 md:p-7 flex flex-col gap-5" aria-label="How the session went">
          <span className="self-start px-2.5 py-1 rounded-full bg-accent-soft-bg border border-accent-soft-border text-brand text-xs font-extrabold">Session done</span>
          <div>
            <h2 className="text-[28px] md:text-[32px] leading-tight font-display font-bold text-text-primary">{headline} {compare && <span className="text-text-secondary font-semibold">{compare}</span>}</h2>
            {leftOut > 0 && <p className="mt-2 text-base text-text-secondary">{leftOut} {leftOut === 1 ? 'question was' : 'questions were'} left unanswered{abhyas ? '. Questions you skipped stay new for a later session; ones where you looked at the answer come back tomorrow.' : '.'}</p>}
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className={tile}>
              <p className="text-[12px] sm:text-[13px] font-semibold text-text-secondary">Score</p>
              <p className="mt-1 font-display text-[20px] sm:text-[28px] font-bold text-text-primary leading-none">{attempted ? `${summary.accuracyPercent}%` : '—'}</p>
              <p className={`mt-1.5 text-[12px] sm:text-[13px] leading-snug font-bold ${diff > 0 ? 'text-status-success-text' : diff < 0 ? 'text-status-warning-text' : 'text-text-secondary'}`}>
                {diff == null ? `${summary.totalWrong} wrong` : diff > 0 ? `up from ${prevPct}%` : diff < 0 ? `down from ${prevPct}%` : `same as last time`}
              </p>
            </div>
            <div className={tile}>
              <p className="text-[12px] sm:text-[13px] font-semibold text-text-secondary">Time</p>
              <p className="mt-1 font-display text-[20px] sm:text-[28px] font-bold text-text-primary leading-none">{formatDuration(summary.totalTimeSpentSeconds)}</p>
              <p className="mt-1.5 text-[12px] sm:text-[13px] leading-snug text-text-secondary">{attempted ? `${Math.round(summary.totalTimeSpentSeconds / attempted)} sec a question` : 'no answers'}</p>
            </div>
            {subs.length > 0 ? (
              <div className={tile}>
                <p className="text-[12px] sm:text-[13px] font-semibold text-text-secondary">Topic progress</p>
                <p className="mt-1 font-display text-[20px] sm:text-[28px] font-bold text-text-primary leading-none">{seenSum} of {qSum}</p>
                <p className="mt-1.5 text-[12px] sm:text-[13px] leading-snug text-text-secondary line-clamp-2 break-words" title={subs.length === 1 ? subs[0].subtopic : undefined}>{subs.length === 1 ? `seen in ${subs[0].subtopic}` : `seen across ${subs.length} subtopics`}</p>
              </div>
            ) : (
              <div className={tile}>
                <p className="text-[12px] sm:text-[13px] font-semibold text-text-secondary">Not answered</p>
                <p className="mt-1 font-display text-[20px] sm:text-[28px] font-bold text-text-primary leading-none">{leftOut}</p>
                <p className="mt-1.5 text-[12px] sm:text-[13px] leading-snug text-text-secondary">of {total} questions</p>
              </div>
            )}
          </div>

          {pr?.masteredNow?.length > 0 && (
            <div className="rounded-[14px] bg-status-success-bg border border-status-success-text/40 px-4 py-3 flex items-start gap-2.5">
              <Icon name="star" className="w-5 h-5 text-status-success-text mt-0.5 shrink-0" />
              <p className="text-[15px] text-text-primary"><b className="text-status-success-text">Mastered now:</b> {pr.masteredNow.join(', ')}. These come back less often from here on.</p>
            </div>
          )}

          {wrongQs.length > 0 ? (
            <div className="rounded-[14px] border border-status-warning-text/40 bg-status-warning-bg px-4 py-3.5">
              <p className="text-[15px] font-extrabold text-status-warning-text">One thing to fix</p>
              <p className="mt-1 text-[15px] leading-relaxed text-text-primary">{fixText}</p>
            </div>
          ) : attempted > 0 ? (
            <div className="rounded-[14px] border border-status-success-text/40 bg-status-success-bg px-4 py-3.5">
              <p className="text-[15px] font-extrabold text-status-success-text">Nothing to fix</p>
              <p className="mt-1 text-[15px] leading-relaxed text-text-primary">Every answer was right.{abhyas ? ' These come back later for revision, so they stick.' : ''}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            {wrongQs.length > 0 ? (
              <>
                <StepButton icon="refresh" disabled={starting} onClick={() => (abhyas ? practiseAgain(wrongQs, 'Mistakes from this session') : onPracticeMistakes(attemptId))}>{starting ? 'Starting…' : `Practise my ${wrongQs.length} mistake${wrongQs.length !== 1 ? 's' : ''}`}</StepButton>
                <StepButton quiet icon="eye" onClick={showMistakes}>Review my mistakes</StepButton>
              </>
            ) : canKeepGoing ? (
              <>
                <StepButton icon="play" disabled={starting} onClick={keepGoing}>{starting ? 'Starting…' : `Keep going in ${result.scope.subtopic || result.scope.topic}`}</StepButton>
                <StepButton quiet icon="eye" onClick={showAll}>Review my answers</StepButton>
              </>
            ) : (
              <>
                <StepButton icon="arrowLeft" onClick={onBack}>{backLabel}</StepButton>
                <StepButton quiet icon="eye" onClick={showAll}>Review my answers</StepButton>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 -mt-1">
            {(wrongQs.length > 0 || canKeepGoing) && <button type="button" onClick={onBack} className="min-h-10 text-[15px] font-bold text-brand hover:underline cursor-pointer">{backLabel}</button>}
            <button type="button" onClick={openFull} className="min-h-10 text-[15px] font-bold text-brand hover:underline cursor-pointer">See the full report</button>
          </div>
        </section>

        {reviewSection}

        <section ref={fullRef} className="flex flex-col gap-4 scroll-mt-28" aria-label="Full report">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-display font-extrabold text-text-primary">Full report</h2>
              <p className="text-sm text-text-tertiary mt-0.5">Charts and details for going deeper. You do not need them to keep practising.</p>
            </div>
            <ActionButton tone="secondary" icon="chevronDown" onClick={() => (fullOpen ? setFullOpen(false) : openFull())} aria-expanded={fullOpen}>{fullOpen ? 'Hide the full report' : 'See the full report'}</ActionButton>
          </div>
          {fullOpen && (
            <>
              {abhyas && <PracticeReport practice={pr} />}
              <Card title="More from this session">
                {weakTopics.length > 0 && (
                  <div className="mb-4">
                    <p className="text-sm font-bold text-status-danger-text mb-2">Topics to revise</p>
                    <div className="flex flex-wrap gap-1.5">{weakTopics.map((t) => <Chip key={t} tone="danger">{t}</Chip>)}</div>
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  <ActionButton tone="secondary" icon="bookmark" onClick={onOpenFlagged}>{abhyas ? 'My bookmarks' : 'My flagged questions'}</ActionButton>
                  <ActionButton tone="secondary" icon="chart" onClick={onViewHistory}>All my sessions</ActionButton>
                </div>
                {attempts && (
                  <p className="text-sm text-text-tertiary mt-4 leading-relaxed">
                    {attempts.remaining > 0
                      ? <>You have <b className="text-text-primary">{attempts.remaining} attempt{attempts.remaining !== 1 ? 's' : ''} left</b> on this test.</>
                      : <>You have used all attempts on this test. Explanations, flagged questions and mistakes practice stay unlimited.</>}
                  </p>
                )}
              </Card>
              {analyticsSection}
            </>
          )}
        </section>

        {reportModal}
      </div>
    );
  }
  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-10 flex flex-col gap-6">
      <div>
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-bold text-text-secondary hover:text-brand mb-3 cursor-pointer">
          <Icon name="arrowLeft" className="w-4 h-4" /> {backLabel}
        </button>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-2"><ModeBadge mode={mode} source={source} /> {result.submittedAt && <span className="text-sm text-text-tertiary">{formatDate(result.submittedAt)}</span>}</div>
            <h1 className="text-3xl font-display font-extrabold text-text-primary tracking-tight">{result.testTitle}</h1>
            <p className="text-base text-text-secondary mt-1">Your results</p>
          </div>
          <ActionButton tone="secondary" icon="chart" onClick={onViewHistory} className="shrink-0 whitespace-nowrap">My progress</ActionButton>
        </div>
      </div>

      {/* 1. Scorecard */}
      <Card>
        <div className="grid lg:grid-cols-[1fr_220px] gap-6 items-center">
          <div>
            <p className={`text-base font-bold mb-4 ${{ good: 'text-status-success-text', bad: 'text-status-danger-text', brand: 'text-brand', muted: 'text-text-tertiary' }[verdict.tone]}`}>{verdict.text}</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {abhyas
                ? <StatCard label="Right" value={`${summary.totalCorrect}/${total}`} sub={`${summary.totalWrong} wrong · ${summary.totalUnattempted} skipped`} tone="brand" />
                : <StatCard label="Score" value={summary.totalMarksObtained} sub={`out of ${summary.totalMarks}`} tone="brand" />}
              <StatCard label="Accuracy" value={`${summary.accuracyPercent}%`} sub={`${summary.totalCorrect} of ${attempted} attempted`} tone={summary.accuracyPercent >= 50 ? 'good' : 'bad'} />
              <StatCard label="Time taken" value={formatDuration(summary.totalTimeSpentSeconds)} sub={practice ? 'no time limit' : `of ${summary.durationMinutes} min`} />
              {isRanked && rank?.value ? (
                <StatCard label="Your rank" value={`#${rank.value}`} sub={`of ${rank.totalParticipants} · ahead of ${Math.round(rank.percentile)}%`} tone="brand" />
              ) : (
                <StatCard label="Skipped" value={summary.totalUnattempted} sub="left blank" />
              )}
            </div>
          </div>
          <div className="h-[200px]" aria-label={`${summary.totalCorrect} correct, ${summary.totalWrong} wrong, ${summary.totalUnattempted} skipped`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={2}>
                  {pieData.map((e) => <Cell key={e.name} fill={PIE_COLORS[e.name]} />)}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-4 text-sm font-semibold mt-2">
          {pieData.map((d) => (
            <span key={d.name} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full" style={{ background: PIE_COLORS[d.name] }} />{d.name}: {d.value}</span>
          ))}
        </div>
      </Card>

      {(cutoff || peers) && (
        <div className={`grid gap-4 ${cutoff && peers ? 'lg:grid-cols-2' : ''}`}>
          {cutoff && <CutoffCard cutoff={cutoff} />}
          {peers && <PeersCard peers={peers} rank={rank} topicBreakdown={topicBreakdown} />}
        </div>
      )}

      {abhyas && <PracticeReport practice={result.practice} />}

      {/* 2. What to do next */}
      <Card title="What to do next" subtitle="The quickest ways to turn this result into improvement.">
        {weakTopics.length > 0 && (
          <div className="mb-4">
            <p className="text-sm font-bold text-status-danger-text mb-2">Topics to revise</p>
            <div className="flex flex-wrap gap-1.5">{weakTopics.map((t) => <Chip key={t} tone="danger">{t}</Chip>)}</div>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {summary.totalWrong > 0 && <ActionButton tone="primary" icon="eye" onClick={showMistakes}>Review my {summary.totalWrong} mistake{summary.totalWrong !== 1 ? 's' : ''}</ActionButton>}
          {summary.totalWrong > 0 && <ActionButton tone="soft" icon="refresh" onClick={() => (abhyas ? practiseAgain(review.filter((q) => q.isCorrect === false), 'Mistakes from this session') : onPracticeMistakes(attemptId))} hint="Practise just the questions you got wrong — this does not use an attempt">Practise my mistakes</ActionButton>}
          <ActionButton tone="secondary" icon="bookmark" onClick={onOpenFlagged}>My flagged questions</ActionButton>
          <ActionButton tone="secondary" icon="layers" onClick={onBack}>{backLabel}</ActionButton>
        </div>
        {attempts && (
          <p className="text-sm text-text-tertiary mt-4 leading-relaxed">
            {attempts.remaining > 0
              ? <>You have <b className="text-text-primary">{attempts.remaining} attempt{attempts.remaining !== 1 ? 's' : ''} left</b> on this test — use {attempts.remaining > 1 ? 'them' : 'it'} for Practice mode to learn from these mistakes, or Test mode to measure your progress.</>
              : <>You have used all attempts on this test. Keep revising with your explanations, flagged questions and mistakes practice — they are unlimited.</>}
          </p>
        )}
      </Card>

      {reviewSection}
      {analyticsSection}
      {reportModal}
    </div>
  );
}
