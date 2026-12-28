import { useEffect, useState } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import Icon from '../components/mcq/Icon';
import ProductSwitch from '../components/mcq/ProductSwitch';
import { ActionButton, Chip, EmptyState, ErrorBanner, MasteryBar, MasteryLegend } from '../components/mcq/ui';
import { useToast } from '../components/Toast';
import { mcq, errorMessage, formatDate } from '../lib/mcqApi';
import { PRODUCTS } from '../lib/mcqProducts';
import { newStudentLayout } from '../lib/features';
import { PageIntro, NextStep, StepButton, SectionLabel } from '../components/today/TodayUI';

// Abhyas home: how the student is doing (daily goal, streak, accuracy, mastery, what is due), what to do
// next, and every subject's question bank with its progress.

const P = PRODUCTS.practice;
const GOALS = [10, 20, 30, 50, 100];
const REMIND_HOUR = 18; // 6 pm India time
const istNow = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000); // read with getUTC*
const istDay = () => istNow().toISOString().slice(0, 10);
const REMINDED_KEY = 'abhyas_goal_reminded';
const REMIND_ON_KEY = 'abhyas_goal_remind';
const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;

// Today's goal: a ring of answers today against the goal, and the goal picker
function GoalCard({ goal, onSetGoal, saving }) {
  const [editing, setEditing] = useState(false);
  const [remind, setRemind] = useState(() => { try { return localStorage.getItem(REMIND_ON_KEY) === '1' && canNotify() && Notification.permission === 'granted'; } catch { return false; } });
  const target = goal?.target || 0;
  const today = goal?.today || 0;
  const pick = async (n) => { await onSetGoal(n); setEditing(false); };
  const toggleRemind = async () => {
    if (remind) { setRemind(false); try { localStorage.removeItem(REMIND_ON_KEY); } catch { /* storage blocked */ } return; }
    if (!canNotify()) return;
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm === 'granted') { setRemind(true); try { localStorage.setItem(REMIND_ON_KEY, '1'); } catch { /* storage blocked */ } }
  };

  if (!target || editing) {
    return (
      <div className="bg-surface border border-border-default rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-text-tertiary"><Icon name="target" className="w-4 h-4" />Daily goal</div>
        <p className="text-sm text-text-secondary">How many questions a day? A small goal you keep beats a big one you skip.</p>
        <div className="flex flex-wrap gap-2">
          {GOALS.map((n) => (
            <button key={n} type="button" disabled={saving} onClick={() => pick(n)} className={`px-3 py-1.5 rounded-lg text-sm font-bold border cursor-pointer disabled:opacity-60 ${n === target ? 'bg-brand text-text-on-accent border-brand' : 'border-border-default text-text-primary hover:border-brand'}`}>{n}</button>
          ))}
          {target > 0 && <button type="button" disabled={saving} onClick={() => pick(0)} className="px-3 py-1.5 rounded-lg text-sm font-bold text-text-tertiary hover:text-text-primary cursor-pointer">No goal</button>}
        </div>
      </div>
    );
  }

  const pct = Math.min(1, today / target);
  const R = 26, C = 2 * Math.PI * R;
  return (
    <div className="bg-surface border border-border-default rounded-2xl p-4 flex items-center gap-4">
      <svg viewBox="0 0 64 64" className="w-16 h-16 shrink-0 -rotate-90" aria-label={`${today} of ${target} questions today`}>
        <circle cx="32" cy="32" r={R} fill="none" strokeWidth="7" className="stroke-sunken" />
        <circle cx="32" cy="32" r={R} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} className={goal.met ? 'stroke-status-success-text' : 'stroke-brand'} style={{ transition: 'stroke-dashoffset .4s' }} />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-text-tertiary"><Icon name="target" className="w-4 h-4" />Today's goal</div>
        <p className="text-xl font-display font-extrabold text-text-primary mt-0.5">{today} <span className="text-sm text-text-tertiary font-bold">/ {target}</span></p>
        <p className={`text-xs ${goal.met ? 'text-status-success-text font-bold' : 'text-text-tertiary'}`}>{goal.met ? 'Goal met for today. Well done.' : `${target - today} more to go`}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
          <button type="button" onClick={() => setEditing(true)} className="text-xs font-bold text-brand cursor-pointer">Change goal</button>
          {canNotify() && Notification.permission !== 'denied' && (
            <button type="button" onClick={toggleRemind} className="text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer">{remind ? 'Evening reminder: on' : 'Remind me at 6 pm'}</button>
          )}
        </div>
      </div>
    </div>
  );
}

// At 6 pm, if the goal is not met: a banner on the page, and a browser notification when the site is open in
// another tab and the student allowed notifications. Once a day at most.
function useGoalReminder(goal) {
  const [evening, setEvening] = useState(() => istNow().getUTCHours() >= REMIND_HOUR);
  useEffect(() => {
    if (evening) return undefined;
    const now = istNow();
    const at = new Date(now);
    at.setUTCHours(REMIND_HOUR, 0, 0, 0);
    const timer = setTimeout(() => setEvening(true), Math.max(1000, at - now));
    return () => clearTimeout(timer);
  }, [evening]);
  const due = evening && goal?.target > 0 && !goal.met;
  useEffect(() => {
    if (!due) return;
    try {
      if (localStorage.getItem(REMINDED_KEY) === istDay()) return;
      if (localStorage.getItem(REMIND_ON_KEY) !== '1' || !canNotify() || Notification.permission !== 'granted') return;
      if (document.visibilityState === 'visible') return; // the banner is enough
      localStorage.setItem(REMINDED_KEY, istDay());
      new Notification(`${P.name}: ${goal.target - goal.today} questions to your goal`, { body: `You have done ${goal.today} of ${goal.target} today. A few minutes now keeps your streak going.`, tag: 'abhyas-goal' });
    } catch { /* notifications or storage blocked */ }
  }, [due, goal]);
  return due;
}

function Stat({ icon, label, value, hint, tone }) {
  const tones = { brand: 'text-brand', success: 'text-status-success-text', warning: 'text-status-warning-text', danger: 'text-status-danger-text' };
  return (
    <div className="bg-surface border border-border-default rounded-2xl p-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-text-tertiary"><Icon name={icon} className="w-4 h-4" />{label}</div>
      <p className={`text-2xl font-display font-extrabold mt-1.5 ${tones[tone] || 'text-text-primary'}`}>{value}</p>
      {hint && <p className="text-xs text-text-tertiary mt-0.5">{hint}</p>}
    </div>
  );
}

function ActivityStrip({ days }) {
  const max = Math.max(1, ...days.map((d) => d.answered));
  return (
    <div className="flex items-end gap-1 h-12" aria-label="Questions answered in the last 14 days">
      {days.map((d) => (
        <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full" title={`${d.day}: ${d.answered} answered`}>
          <div className={`w-full rounded-sm ${d.answered ? 'bg-brand' : 'bg-sunken'}`} style={{ height: `${d.answered ? Math.max(12, (d.answered / max) * 100) : 8}%` }} />
        </div>
      ))}
    </div>
  );
}

function SubjectCard({ s, onOpen }) {
  const pricing = s.pricing;
  const price = pricing ? (pricing.useDiscount ? pricing.discountedPrice : pricing.price) : null;
  const pct = s.questions ? Math.round((s.progress.seen / s.questions) * 100) : 0;
  const mastered = s.progress.mastered || 0;
  return (
    <button type="button" onClick={onOpen} className="group text-left bg-surface border border-border-default hover:border-brand rounded-2xl p-5 flex flex-col gap-4 hover:shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
      <div className="flex items-center justify-between gap-2">
        <Chip>{s.topics} topics · {s.subtopics} subtopics</Chip>
        {s.isOwned
          ? <Chip tone="success"><Icon name="check" className="w-3 h-3" /> Unlocked</Chip>
          : <Chip tone="warning"><Icon name="lock" className="w-3 h-3" /> {price != null ? `₹${price}` : 'Locked'}</Chip>}
      </div>
      <div>
        <h3 className="font-display font-extrabold text-xl text-text-primary group-hover:text-brand transition-colors">{s.subject}</h3>
        <p className="text-sm text-text-tertiary mt-1">{s.questions.toLocaleString()} questions · {s.cseQuestions} from UPSC CSE</p>
      </div>
      <div className="w-full">
        <div className="flex justify-between gap-3 text-sm mb-1.5">
          <span className="text-text-secondary font-medium">{s.progress.seen.toLocaleString()} practised ({pct}%) · <span className="text-status-success-text font-bold">{mastered.toLocaleString()} locked in</span></span>
          {s.progress.accuracy != null && <span className="text-text-tertiary">{s.progress.accuracy}% right</span>}
        </div>
        <MasteryBar seen={s.progress.seen} mastered={mastered} total={s.questions} />
        <p className="text-xs text-text-tertiary mt-1.5">{s.progress.subtopicsMastered || 0} of {s.subtopics} subtopics mastered</p>
      </div>
      <div className="w-full flex items-center justify-between">
        {s.progress.due > 0 ? <Chip tone="info"><Icon name="repeat" className="w-3 h-3" /> {s.progress.due} due</Chip> : <span />}
        <span className="flex items-center gap-1.5 text-sm font-bold text-brand group-hover:gap-2.5 transition-all">{s.isOwned ? 'Open topics' : 'See topics'} <Icon name="arrowRight" className="w-4 h-4" /></span>
      </div>
    </button>
  );
}

export default function AbhyasHome({ user, onOpenSubject, onStarted, onResume, onReview, onOpenFlagged, onOpenHistory, onOpenNotes, onSwitchProduct }) {
  const toast = useToast();
  const [subjects, setSubjects] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const remindNow = useGoalReminder(summary?.goal);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([mcq('/practice/subjects'), mcq('/practice/summary')]).then(([s, sum]) => {
      if (cancelled) return;
      if (s.status === 'fulfilled') setSubjects(s.value.subjects || []);
      else setError(errorMessage(s.reason, 'Could not load subjects.'));
      if (sum.status === 'fulfilled') setSummary(sum.value);
    });
    return () => { cancelled = true; };
  }, [reload]);

  const start = async (key, body) => {
    setBusy(key);
    try {
      const data = await mcq('/practice/start', { method: 'POST', body });
      onStarted(data.attemptId, body.subject);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const setGoal = async (goal) => {
    setSavingGoal(true);
    try {
      await mcq('/practice/goal', { method: 'PUT', body: { goal } });
      setSummary((s) => s && { ...s, goal: { ...s.goal, target: goal, met: goal > 0 && s.goal.today >= goal } });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingGoal(false);
    }
  };

  if (!subjects && !error) {
    return <div className="flex items-center justify-center min-h-[60vh]"><LoadingSpinner text={`Loading ${P.name}...`} /></div>;
  }

  const t = summary?.totals;
  const active = (t?.questionsSeen || 0) > 0;
  const newLayout = newStudentLayout(user);
  const mostDue = [...(subjects || [])].sort((a, b) => b.progress.due - a.progress.due)[0];

  const nextCards = (summary?.next || []).map((n) => {
    if (n.kind === 'resume') return { key: 'resume', icon: 'play', title: n.label, text: 'You left this session unfinished', action: 'Resume', onClick: () => onResume(n.attemptId) };
    if (n.kind === 'weakmix') return { key: 'weakmix', icon: 'zap', title: n.label, text: `${n.subject} · your mistakes, what is due and your weakest subtopics, mixed`, action: 'Start', onClick: () => start('weakmix', { subject: n.subject, which: 'weak', count: 20 }) };
    if (n.kind === 'due' && mostDue?.progress.due) return { key: 'due', icon: 'repeat', title: n.label, text: 'Spaced revision: questions come back just before you forget them', action: 'Revise now', onClick: () => start('due', { subject: mostDue.subject, which: 'due', count: 20 }) };
    if (n.kind === 'weak') return { key: 'weak', icon: 'target', title: n.label, text: `${n.topic} · fix your mistakes here`, action: 'Practise', onClick: () => start('weak', { subject: n.subject, topic: n.topic, subtopic: n.subtopic, which: 'mistakes', count: 20 }) };
    if (n.kind === 'continue') return { key: 'continue', icon: 'arrowRight', title: n.label, text: `${n.topic} · next new questions`, action: 'Continue', onClick: () => start('continue', { subject: n.subject, topic: n.topic, subtopic: n.subtopic, which: 'new', count: 20 }) };
    return null;
  }).filter(Boolean);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10 flex flex-col gap-8">
      {newLayout ? (
        <PageIntro
          title={P.name}
          text="Practise past questions topic by topic. See why each answer is right; wrong answers come back for revision."
          actions={<>
            <ActionButton icon="notepad" onClick={onOpenNotes}>My notes{t?.notes ? ` (${t.notes})` : ''}</ActionButton>
            <ActionButton icon="bookmark" onClick={onOpenFlagged}>Bookmarks{t?.bookmarked ? ` (${t.bookmarked})` : ''}</ActionButton>
            <ActionButton icon="history" onClick={onOpenHistory}>History</ActionButton>
          </>}
        />
      ) : <>
      <ProductSwitch current="practice" onSwitch={onSwitchProduct} isAdmin={user?.isAdmin} />
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-default pb-6">
        <div>
          <p className="text-sm font-bold text-brand uppercase tracking-wider flex items-center gap-1.5"><Icon name={P.icon} className="w-4 h-4" /> {P.tagline}</p>
          <h1 className="text-3xl md:text-4xl font-display font-extrabold text-text-primary tracking-tight mt-1">{P.name}</h1>
          <p className="text-base text-text-secondary mt-2 max-w-2xl">{P.blurb}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionButton icon="notepad" onClick={onOpenNotes}>My notes{t?.notes ? ` (${t.notes})` : ''}</ActionButton>
          <ActionButton icon="bookmark" onClick={onOpenFlagged}>Bookmarks{t?.bookmarked ? ` (${t.bookmarked})` : ''}</ActionButton>
          <ActionButton icon="history" onClick={onOpenHistory}>History</ActionButton>
        </div>
      </header>
      </>}

      {error && <ErrorBanner onRetry={() => { setError(''); setReload((k) => k + 1); }}>{error}</ErrorBanner>}

      {newLayout && summary && (nextCards[0] ? (
        <NextStep
          title={nextCards[0].title}
          text={nextCards[0].text}
          primary={<StepButton onClick={nextCards[0].onClick} disabled={!!busy}>{busy === nextCards[0].key ? 'Starting…' : nextCards[0].action}</StepButton>}
        />
      ) : (
        <NextStep
          title="Choose a subject to start"
          text={`Open a subject below and pick a topic. ${subjects?.some((s) => !s.isOwned) ? 'The first questions of every subtopic are free. ' : ''}The topics asked most often in UPSC are marked.`}
          primary={<StepButton onClick={() => document.getElementById('abhyas-subjects')?.scrollIntoView({ behavior: 'smooth' })}>See the subjects</StepButton>}
        />
      ))}


      {remindNow && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-soft-border bg-accent-soft-bg px-4 py-3">
          <p className="text-sm text-text-primary"><b>Evening check:</b> {summary.goal.today} of {summary.goal.target} questions done today. {summary.goal.target - summary.goal.today} more to reach your goal.</p>
          <ActionButton size="sm" tone="primary" icon="play" disabled={!!busy}
            onClick={() => (summary.weakMix
              ? start('weakmix', { subject: summary.weakMix.subject, which: 'weak', count: Math.max(5, summary.goal.target - summary.goal.today) })
              : nextCards[0]?.onClick())}>
            Practise now
          </ActionButton>
        </div>
      )}

      {summary && (active || summary.goal?.target > 0) && (
        <section className="grid grid-cols-2 lg:grid-cols-6 gap-3" aria-label="Your practice">
          <div className="col-span-2"><GoalCard goal={summary.goal} onSetGoal={setGoal} saving={savingGoal} /></div>
          <Stat icon="flame" label="Streak" value={`${summary.streak.streak} day${summary.streak.streak === 1 ? '' : 's'}`} hint={`${summary.streak.today} answered today`} tone={summary.streak.streak ? 'warning' : undefined} />
          <Stat icon="check" label="Accuracy" value={t.accuracy != null ? `${t.accuracy}%` : '—'} hint={`First try: ${t.firstTryAccuracy ?? '—'}%`} tone="success" />
          <Stat icon="star" label="Locked in" value={(t.mastered || 0).toLocaleString()} hint={`of ${t.questionsSeen.toLocaleString()} practised`} tone="success" />
          <Stat icon="repeat" label="Due today" value={t.due} hint="for revision" tone={t.due ? 'brand' : undefined} />
        </section>
      )}

      {active && (
        <section className="bg-surface border border-border-default rounded-2xl p-4 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end" aria-label="Last 14 days">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-text-tertiary"><Icon name="calendar" className="w-4 h-4" />Last 14 days</div>
            <div className="mt-2"><ActivityStrip days={summary.streak.last14} /></div>
          </div>
          <p className="text-xs text-text-tertiary md:text-right">{t.minutes} min practised · {t.mistakesFixed} mistakes fixed · {t.mistakesOpen} still open</p>
        </section>
      )}

      {(newLayout ? nextCards.slice(1) : nextCards).length > 0 && (
        <section aria-label="Next for you">
          {newLayout
            ? <SectionLabel>Also waiting for you</SectionLabel>
            : <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-3">Next for you</h2>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(newLayout ? nextCards.slice(1) : nextCards).map((c) => (
              <button key={c.key} type="button" disabled={!!busy} onClick={c.onClick} className="group text-left flex items-center gap-3 bg-surface border border-border-default hover:border-brand rounded-2xl p-4 transition-all cursor-pointer disabled:opacity-60">
                <span className="w-10 h-10 rounded-xl bg-accent-soft-bg text-brand flex items-center justify-center shrink-0"><Icon name={c.icon} className="w-5 h-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-text-primary truncate">{c.title}</span>
                  <span className="block text-xs text-text-tertiary truncate">{c.text}</span>
                </span>
                <span className="text-sm font-bold text-brand whitespace-nowrap">{busy === c.key ? 'Starting…' : c.action}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!active && summary && !(summary.goal?.target > 0) && (
        <section className="max-w-md"><GoalCard goal={summary.goal} onSetGoal={setGoal} saving={savingGoal} /></section>
      )}

      {!active && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3" aria-label="How it works">
          {[
            ['layers', 'Choose a topic', 'Open a subject and pick a topic or subtopic. The most-asked ones are marked.'],
            ['check', 'Answer and check', 'See the right answer, a full explanation, where it was asked, and how others answered.'],
            ['repeat', 'Revise on time', 'Wrong answers come back as "My mistakes". Right ones return for revision days later. Right again then, and it is locked in.']
          ].map(([icon, title, text]) => (
            <div key={title} className="flex gap-3 bg-surface border border-border-default rounded-2xl p-4">
              <span className="w-10 h-10 rounded-xl bg-sunken text-brand flex items-center justify-center shrink-0"><Icon name={icon} className="w-5 h-5" /></span>
              <div><p className="text-sm font-extrabold text-text-primary">{title}</p><p className="text-sm text-text-secondary leading-relaxed">{text}</p></div>
            </div>
          ))}
        </section>
      )}

      <section aria-label="Subjects" id="abhyas-subjects" className="scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">Subjects</h2>
          <MasteryLegend />
        </div>
        {subjects?.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {subjects.map((s) => <SubjectCard key={s.subject} s={s} onOpen={() => onOpenSubject(s.subject)} />)}
          </div>
        ) : (
          <EmptyState icon="layers" title="No question banks yet">Subjects appear here as soon as they are added.</EmptyState>
        )}
      </section>

      {(summary?.weak?.length > 0 || summary?.strong?.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[['Needs work', summary.weak, 'danger'], ['Strong', summary.strong, 'success']].map(([title, rows, tone]) => rows.length > 0 && (
            <div key={title} className="bg-surface border border-border-default rounded-2xl p-5">
              <h2 className="text-base font-extrabold text-text-primary mb-3">{title}</h2>
              <ul className="divide-y divide-border-subtle">
                {rows.map((r) => (
                  <li key={`${r.subject}${r.topic}${r.subtopic}`} className="py-2.5 flex items-center justify-between gap-3">
                    <button type="button" onClick={() => onOpenSubject(r.subject, r.topic)} className="text-left min-w-0 cursor-pointer">
                      <span className="block text-sm font-bold text-text-primary truncate hover:text-brand">{r.subtopic}</span>
                      <span className="block text-xs text-text-tertiary truncate">{r.subject} › {r.topic} · {r.seen} done</span>
                    </button>
                    <Chip tone={tone}>{r.accuracy}%</Chip>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {summary?.recent?.length > 0 && (
        <section className="bg-surface border border-border-default rounded-2xl p-5">
          <h2 className="text-base font-extrabold text-text-primary mb-3">Recent sessions</h2>
          <ul className="divide-y divide-border-subtle">
            {summary.recent.map((r) => (
              <li key={r.attemptId} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text-primary truncate">{r.label}</p>
                  <p className="text-xs text-text-tertiary">{r.subject} · {formatDate(r.submittedAt)} · {r.correct} right, {r.wrong} wrong{r.skipped ? `, ${r.skipped} left` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  {r.mastery && <Chip tone="info">Mastery test · {r.score}/{r.maxScore}</Chip>}
                  <Chip tone={r.accuracy >= 70 ? 'success' : r.accuracy >= 50 ? 'warning' : 'danger'}>{r.accuracy}%</Chip>
                  <ActionButton size="sm" icon="chart" onClick={() => onReview(r.attemptId)}>Review</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
