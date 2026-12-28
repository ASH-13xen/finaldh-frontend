import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import Icon from './Icon';
import { Card, Chip } from './ui';
import { formatDate } from '../../lib/mcqApi';

// The analysis blocks added with the Word-file overhaul (exam-style cut-off gap, you vs topper,
// community difficulty, attempt strategy, type / exam / year tables, mistake log, trend).

const fmt = (n) => (n === null || n === undefined ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''));
const accTone = (a) => (a === null || a === undefined ? 'text-text-tertiary' : a >= 70 ? 'text-status-success-text' : a >= 45 ? 'text-status-warning-text' : 'text-status-danger-text');

function MiniBar({ value, tone = 'bg-brand' }) {
  const w = Math.max(0, Math.min(100, value || 0));
  return (
    <div className="h-2 w-full rounded-full bg-sunken overflow-hidden">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${w}%` }} />
    </div>
  );
}

function QuestionChips({ items, onGo, tone, render }) {
  if (!items?.length) return <p className="text-sm text-text-tertiary">None in this attempt.</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((it) => (
        <button key={it.order ?? it} type="button" onClick={() => onGo?.(it.order ?? it)} className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer hover:opacity-80 ${tone}`}>
          {render ? render(it) : `Q${it.order ?? it}`}
        </button>
      ))}
    </div>
  );
}

export function CutoffCard({ cutoff }) {
  const { expected, score, gap, cleared, moreCorrectNeeded, wrongToFix } = cutoff;
  return (
    <Card title="Against the expected cut-off" subtitle="Where this score would stand on exam day.">
      <div className="flex items-center gap-5">
        <div className={`shrink-0 w-24 h-24 rounded-full border-4 flex flex-col items-center justify-center ${cleared ? 'border-status-success-text text-status-success-text' : 'border-status-danger-text text-status-danger-text'}`}>
          <span className="text-xl font-extrabold leading-none tabular-nums">{gap >= 0 ? '+' : ''}{fmt(gap)}</span>
          <span className="text-[10px] font-bold uppercase mt-1">{cleared ? 'above' : 'below'}</span>
        </div>
        <div className="text-sm text-text-secondary leading-relaxed">
          <p>You scored <b className="text-text-primary">{fmt(score)}</b>; the expected cut-off is <b className="text-text-primary">{fmt(expected)}</b>.</p>
          {cleared ? (
            <p className="mt-1 text-status-success-text font-semibold">You would have cleared it. Keep the accuracy steady.</p>
          ) : (
            <p className="mt-1">To clear it you need about <b className="text-text-primary">{moreCorrectNeeded} more correct answer{moreCorrectNeeded !== 1 ? 's' : ''}</b>, or to turn <b className="text-text-primary">{wrongToFix} wrong answer{wrongToFix !== 1 ? 's' : ''}</b> into right ones.</p>
          )}
        </div>
      </div>
    </Card>
  );
}

export function PeersCard({ peers, rank, topicBreakdown = [] }) {
  const rows = [
    { label: 'You', value: peers.you, tone: 'bg-brand' },
    { label: 'Average', value: peers.average, tone: 'bg-text-tertiary/60' },
    { label: 'Topper', value: peers.topper, tone: 'bg-status-success-text' }
  ];
  const top = Math.max(1, ...rows.map((r) => r.value || 0));
  const mine = new Map(topicBreakdown.map((t) => [t.topic, t.accuracy]));
  const topics = (peers.topicAverages || [])
    .filter((t) => mine.has(t.topic) && t.accuracy !== null && mine.get(t.topic) !== null)
    .map((t) => ({ topic: t.topic, you: mine.get(t.topic), avg: t.accuracy, diff: Math.round((mine.get(t.topic) - t.accuracy) * 10) / 10 }))
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 6);
  return (
    <Card title="You vs other students" subtitle={`${peers.participants} student${peers.participants !== 1 ? 's' : ''} have taken this test (first attempts).${rank?.value ? ` You are #${rank.value}.` : ''}`}>
      <div className="flex flex-col gap-2.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3">
            <span className="w-16 text-sm font-bold text-text-secondary">{r.label}</span>
            <div className="flex-1"><MiniBar value={(Math.max(0, r.value) / top) * 100} tone={r.tone} /></div>
            <span className="w-14 text-right text-sm font-extrabold text-text-primary tabular-nums">{fmt(r.value)}</span>
          </div>
        ))}
      </div>
      {topics.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">Topic accuracy vs the average</p>
          <div className="flex flex-col gap-1.5">
            {topics.map((t) => (
              <div key={t.topic} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-text-secondary truncate">{t.topic}</span>
                <span className="shrink-0 tabular-nums text-text-tertiary">{fmt(t.you)}% vs {fmt(t.avg)}% <b className={t.diff >= 0 ? 'text-status-success-text' : 'text-status-danger-text'}>{t.diff >= 0 ? '+' : ''}{fmt(t.diff)}</b></span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export function SubtopicTable({ rows }) {
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-sm min-w-[520px]">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-text-tertiary">
            <th className="px-2 py-2 font-extrabold">Subtopic</th>
            <th className="px-2 py-2 font-extrabold text-center">Right</th>
            <th className="px-2 py-2 font-extrabold text-center">Wrong</th>
            <th className="px-2 py-2 font-extrabold text-center">Skipped</th>
            <th className="px-2 py-2 font-extrabold text-right">Accuracy</th>
            <th className="px-2 py-2 font-extrabold text-right">Avg time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.topic}-${r.subtopic}`} className="border-t border-border-subtle">
              <td className="px-2 py-2"><span className="block font-semibold text-text-primary">{r.subtopic}</span><span className="block text-xs text-text-tertiary">{r.topic}</span></td>
              <td className="px-2 py-2 text-center text-status-success-text font-bold">{r.correct}</td>
              <td className="px-2 py-2 text-center text-status-danger-text font-bold">{r.wrong}</td>
              <td className="px-2 py-2 text-center text-text-tertiary">{r.skipped}</td>
              <td className={`px-2 py-2 text-right font-extrabold ${accTone(r.accuracy)}`}>{r.accuracy === null ? '—' : `${fmt(r.accuracy)}%`}</td>
              <td className="px-2 py-2 text-right text-text-secondary tabular-nums">{r.avgTime}s</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BreakdownTable({ rows, labelKey, header }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="hidden sm:grid grid-cols-[minmax(0,1.4fr)_70px_minmax(0,1fr)_60px] gap-3 text-xs uppercase tracking-wider text-text-tertiary font-extrabold px-1">
        <span>{header}</span><span className="text-center">Q</span><span>Accuracy</span><span className="text-right">Marks</span>
      </div>
      {rows.map((r) => (
        <div key={r[labelKey]} className="grid grid-cols-[minmax(0,1.4fr)_70px_minmax(0,1fr)_60px] gap-3 items-center px-1">
          <span className="text-sm font-semibold text-text-primary truncate" title={r[labelKey]}>{r[labelKey]}</span>
          <span className="text-xs text-text-tertiary text-center tabular-nums">{r.correct}✓ {r.wrong}✗ {r.skipped ? `${r.skipped}–` : ''}</span>
          <div className="flex items-center gap-2">
            <MiniBar value={r.accuracy ?? 0} tone={r.accuracy >= 70 ? 'bg-status-success-text' : r.accuracy >= 45 ? 'bg-status-warning-text' : 'bg-status-danger-text'} />
            <span className={`w-12 text-right text-xs font-extrabold ${accTone(r.accuracy)}`}>{r.accuracy === null ? '—' : `${Math.round(r.accuracy)}%`}</span>
          </div>
          <span className={`text-sm text-right font-bold tabular-nums ${r.marks < 0 ? 'text-status-danger-text' : 'text-text-secondary'}`}>{fmt(r.marks)}</span>
        </div>
      ))}
    </div>
  );
}

const CONF_LABEL = { sure: '100% sure', elimination: 'Eliminated options', guess: 'Just a guess' };

export function StrategyCard({ strategy }) {
  const { breakEvenAccuracy, yourAccuracy, netMarksPerAttempt, attemptRate, byConfidence = [], advice } = strategy;
  const rated = byConfidence.filter((c) => c.count > 0);
  return (
    <Card title="Should you have attempted more, or fewer?" subtitle={`With UPSC negative marking an answer pays off only above ${fmt(breakEvenAccuracy)}% accuracy.`}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-sunken border border-border-default rounded-xl p-3.5"><p className={`text-2xl font-extrabold ${accTone(yourAccuracy)}`}>{yourAccuracy === null ? '—' : `${fmt(yourAccuracy)}%`}</p><p className="text-xs font-semibold text-text-secondary mt-1">Your accuracy</p></div>
        <div className="bg-sunken border border-border-default rounded-xl p-3.5"><p className="text-2xl font-extrabold text-text-primary">{fmt(breakEvenAccuracy)}%</p><p className="text-xs font-semibold text-text-secondary mt-1">Break-even accuracy</p></div>
        <div className="bg-sunken border border-border-default rounded-xl p-3.5"><p className={`text-2xl font-extrabold ${netMarksPerAttempt < 0 ? 'text-status-danger-text' : 'text-brand'}`}>{netMarksPerAttempt === null ? '—' : `${netMarksPerAttempt >= 0 ? '+' : ''}${fmt(netMarksPerAttempt)}`}</p><p className="text-xs font-semibold text-text-secondary mt-1">Marks per attempt</p></div>
        <div className="bg-sunken border border-border-default rounded-xl p-3.5"><p className="text-2xl font-extrabold text-text-primary">{attemptRate === null ? '—' : `${fmt(attemptRate)}%`}</p><p className="text-xs font-semibold text-text-secondary mt-1">Questions attempted</p></div>
      </div>
      <p className="text-sm text-text-secondary mt-4 leading-relaxed bg-accent-soft-bg border border-accent-soft-border rounded-xl p-3.5">{advice}</p>
      {rated.length > 0 && (
        <div className="mt-4 flex flex-col gap-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">By how sure you were</p>
          {rated.map((c) => (
            <div key={c.tag} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-text-primary">{CONF_LABEL[c.tag]} <span className="text-text-tertiary font-normal">({c.count})</span></span>
              <span className="flex items-center gap-2">
                <span className={`font-bold ${accTone(c.accuracy)}`}>{fmt(c.accuracy)}%</span>
                <span className={`font-bold tabular-nums ${c.netMarks < 0 ? 'text-status-danger-text' : 'text-status-success-text'}`}>{c.netMarks >= 0 ? '+' : ''}{fmt(c.netMarks)} marks</span>
                <Chip tone={c.worthIt ? 'success' : 'danger'}>{c.worthIt ? 'worth attempting' : 'cost you marks'}</Chip>
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function CommunityDifficultyCard({ data, onGo }) {
  if (!data?.available) {
    return (
      <Card title="Easy misses and tough wins">
        <p className="text-sm text-text-tertiary leading-relaxed">
          This appears once enough students have answered these questions (each needs at least 5 answers). {data?.coverage ? `${data.coverage} question${data.coverage !== 1 ? 's have' : ' has'} enough so far.` : 'None have enough yet.'}
        </p>
      </Card>
    );
  }
  return (
    <Card title="Easy misses and tough wins" subtitle="Difficulty here comes from how every student did on each question.">
      <div className="grid sm:grid-cols-3 gap-3">
        {data.bands.map((b) => (
          <div key={b.band} className="bg-sunken border border-border-default rounded-xl p-3.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">{b.band}</p>
            <p className={`text-2xl font-extrabold mt-1 ${accTone(b.accuracy)}`}>{b.accuracy === null ? '—' : `${Math.round(b.accuracy)}%`}</p>
            <p className="text-xs text-text-tertiary mt-0.5">{b.correct} right · {b.wrong} wrong · {b.skipped} skipped</p>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4 mt-4">
        <div>
          <p className="text-sm font-bold text-status-danger-text mb-2">Easy misses: most students got these right</p>
          <QuestionChips items={data.easyMisses} onGo={onGo} tone="border-status-danger-text/40 bg-status-danger-bg text-status-danger-text" render={(it) => `Q${it.order} · ${Math.round(it.communityPct)}%`} />
          {data.skippedButEasy > 0 && <p className="text-xs text-text-tertiary mt-2">{data.skippedButEasy} of these you skipped, so they were free marks left on the table.</p>}
        </div>
        <div>
          <p className="text-sm font-bold text-status-success-text mb-2">Tough wins: most students got these wrong</p>
          <QuestionChips items={data.toughWins} onGo={onGo} tone="border-status-success-text/40 bg-status-success-bg text-status-success-text" render={(it) => `Q${it.order} · ${Math.round(it.communityPct)}%`} />
        </div>
      </div>
    </Card>
  );
}

export function TimeVsOthersCard({ data, onGo }) {
  return (
    <Card title="Your time vs everyone's" subtitle={`On ${data.questions} questions where enough students have answered.`}>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-sunken border border-border-default rounded-xl p-3.5"><p className="text-2xl font-extrabold text-brand">{data.yourAvg}s</p><p className="text-xs font-semibold text-text-secondary mt-1">Your average per question</p></div>
        <div className="bg-sunken border border-border-default rounded-xl p-3.5"><p className="text-2xl font-extrabold text-text-primary">{data.othersAvg}s</p><p className="text-xs font-semibold text-text-secondary mt-1">Others' average</p></div>
      </div>
      <div className="grid md:grid-cols-2 gap-4 mt-4">
        <div><p className="text-sm font-bold text-text-primary mb-2">Took much longer than others</p><QuestionChips items={data.muchSlower} onGo={onGo} tone="border-status-warning-text/40 bg-status-warning-bg text-status-warning-text" /></div>
        <div><p className="text-sm font-bold text-text-primary mb-2">Rushed and got wrong</p><QuestionChips items={data.muchFaster} onGo={onGo} tone="border-status-danger-text/40 bg-status-danger-bg text-status-danger-text" /></div>
      </div>
    </Card>
  );
}

export function OptionHabitsCard({ data }) {
  return (
    <Card title="Option habits" subtitle="How often you picked each letter, next to how often it was the answer. A big gap means you lean on one letter when unsure.">
      <div className="flex flex-col gap-2.5">
        {['A', 'B', 'C', 'D'].map((k) => (
          <div key={k} className="grid grid-cols-[24px_1fr_auto] items-center gap-3">
            <span className="text-sm font-extrabold text-text-primary">{k}</span>
            <div className="flex flex-col gap-1">
              <MiniBar value={data.yourPicks[k]} tone="bg-brand" />
              <MiniBar value={data.answerKey[k]} tone="bg-text-tertiary/50" />
            </div>
            <span className="text-xs text-text-tertiary tabular-nums text-right whitespace-nowrap">you {Math.round(data.yourPicks[k] || 0)}% · key {Math.round(data.answerKey[k] || 0)}%</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

const MISTAKE_TAGS = [
  { tag: 'concept', label: "Didn't know it", tone: 'danger' },
  { tag: 'silly', label: 'Silly mistake', tone: 'warning' },
  { tag: 'misread', label: 'Misread the question', tone: 'warning' },
  { tag: 'guess', label: 'Guessed', tone: 'info' },
  { tag: 'time', label: 'Rushed / no time', tone: 'info' }
];

export function MistakeTagPicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border-subtle">
      <span className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">Why did you get it wrong?</span>
      {MISTAKE_TAGS.map((m) => (
        <button
          key={m.tag}
          type="button"
          aria-pressed={value === m.tag}
          onClick={() => onChange(value === m.tag ? null : m.tag)}
          className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${value === m.tag ? 'bg-brand border-brand text-text-on-accent' : 'bg-sunken border-border-default text-text-secondary hover:border-text-tertiary'}`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

export function MistakeLogCard({ log, onTag }) {
  const total = MISTAKE_TAGS.reduce((s, m) => s + (log[m.tag] || 0), 0) + (log.untagged || 0);
  const top = MISTAKE_TAGS.filter((m) => log[m.tag] > 0).sort((a, b) => log[b.tag] - log[a.tag])[0];
  const advice = {
    concept: 'Most of your losses are gaps in knowledge. Revise those subtopics in Abhyas before the next test.',
    silly: 'Most losses were careless. Slow down on the last read of each option and watch words like "not" and "only".',
    misread: 'You often misread the question. Underline the ask (correct / incorrect, which / which not) before reading options.',
    guess: 'Many losses were guesses. Guess only when you can rule out two options.',
    time: 'Time pressure cost you marks. Practise timed Mastery checks to build speed.'
  };
  return (
    <Card title="Mistake log" subtitle="Tag each wrong answer in the review. The pattern tells you what to fix first.">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {MISTAKE_TAGS.map((m) => (
          <div key={m.tag} className="bg-sunken border border-border-default rounded-xl p-3">
            <p className="text-xl font-extrabold text-text-primary">{log[m.tag] || 0}</p>
            <p className="text-xs font-semibold text-text-secondary mt-0.5">{m.label}</p>
          </div>
        ))}
        <button type="button" onClick={onTag} className="bg-surface border border-dashed border-border-default rounded-xl p-3 text-left cursor-pointer hover:border-brand">
          <p className="text-xl font-extrabold text-text-tertiary">{log.untagged || 0}</p>
          <p className="text-xs font-semibold text-brand mt-0.5">Not tagged yet →</p>
        </button>
      </div>
      {top && total > 0 && <p className="text-sm text-text-secondary mt-4 leading-relaxed bg-accent-soft-bg border border-accent-soft-border rounded-xl p-3.5"><Icon name="sparkles" className="w-4 h-4 inline -mt-0.5 mr-1 text-brand" />{advice[top.tag]}</p>}
    </Card>
  );
}

export function TrendCard({ trend }) {
  const data = trend.map((t, i) => ({ ...t, n: i + 1, label: t.title }));
  return (
    <Card title="Your recent attempts" subtitle="Accuracy across your last attempts of the same kind in this subject. This one is highlighted.">
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: 0, right: 16, top: 10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
            <XAxis dataKey="n" stroke="var(--color-text-tertiary)" fontSize={12} />
            <YAxis domain={[0, 100]} stroke="var(--color-text-tertiary)" fontSize={12} />
            <ReferenceLine y={50} stroke="var(--color-border-default)" strokeDasharray="4 4" />
            <Tooltip content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload;
              return (
                <div className="bg-surface-raised border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary shadow-xl max-w-60">
                  <p className="font-bold text-text-primary">{d.title}</p>
                  {d.submittedAt && <p className="text-xs">{formatDate(d.submittedAt)}</p>}
                  <p>Accuracy {fmt(d.accuracy)}% · score {fmt(d.score)}/{fmt(d.totalMarks)}</p>
                </div>
              );
            }} />
            <Line type="monotone" dataKey="accuracy" stroke="var(--color-brand)" strokeWidth={2.5}
              dot={(p) => <circle key={p.index} cx={p.cx} cy={p.cy} r={p.payload.current ? 6 : 3.5} fill={p.payload.current ? 'var(--color-brand)' : 'var(--color-surface)'} stroke="var(--color-brand)" strokeWidth={2} />} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
