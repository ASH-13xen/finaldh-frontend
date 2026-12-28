import { useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import Icon from '../components/mcq/Icon';
import { ActionButton, Chip, ErrorBanner, MasteryBar, MasteryLegend, Modal } from '../components/mcq/ui';
import RazorpayCheckout from '../components/RazorpayCheckout';
import { useToast } from '../components/Toast';
import { mcq, errorMessage, formatDate } from '../lib/mcqApi';
import { PRODUCTS, checkoutKind, subjectCheckoutTitle, subjectTelegramMessage, UNLOCK_LINE, requestIsFor } from '../lib/mcqProducts';

// One subject's question bank as a syllabus tree: every topic and subtopic with how many questions it
// has, how often UPSC CSE asked from it, and how far the student has got (practised and locked in). Pick
// one node, or tick several to mix them, choose what to practise, start. Search finds single questions;
// the report card shows how one subtopic is going.

const P = PRODUCTS.practice;

const IMPORTANCE = {
  high: { label: 'Most asked', tone: 'danger' },
  medium: { label: 'Often asked', tone: 'warning' },
  low: { label: '', tone: 'neutral' }
};
const MASTERY_TONE = { Mastered: 'success', 'Getting there': 'info', Learning: 'warning', 'Not started': 'neutral' };
const STATUS = { new: { label: 'New', tone: 'neutral' }, right: { label: 'Right', tone: 'success' }, wrong: { label: 'Wrong', tone: 'danger' } };

const WHICH = [
  { id: 'new', label: 'New questions', hint: 'ones you have not seen', count: (n) => Math.max(0, n.questions - n.seen) },
  { id: 'mistakes', label: 'My mistakes', hint: 'got wrong or skipped', count: (n) => n.wrong },
  { id: 'due', label: 'Revision due', hint: 'spaced revision', count: (n) => n.due },
  { id: 'weak', label: 'Weak-areas mix', hint: 'mistakes, revision and weak subtopics', count: () => null },
  { id: 'bookmarked', label: 'Bookmarked', hint: 'your saved questions', count: () => null },
  { id: 'noted', label: 'With my notes', hint: 'questions you wrote a note on', count: () => null },
  { id: 'all', label: 'All questions', hint: 'everything here', count: (n) => n.questions }
];
const YEARS = [
  { id: 'all', label: 'All years' },
  { id: 'recent', label: 'Last 10 years', from: new Date().getFullYear() - 10 },
  { id: '2010s', label: '2010–2019', from: 2010, to: 2019 },
  { id: 'old', label: 'Before 2010', to: 2009 }
];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function StartSheet({ subject, node, onClose, onStarted, preview }) {
  const toast = useToast();
  const suggested = node.questions - node.seen > 0 ? 'new' : node.wrong > 0 ? 'mistakes' : 'all';
  const [which, setWhich] = useState(node.which || suggested);
  const [count, setCount] = useState(20);
  const [onlyCse, setOnlyCse] = useState(false);
  const [years, setYears] = useState('all');
  const [order, setOrder] = useState('file');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    const y = YEARS.find((x) => x.id === years);
    const where = node.scopes ? { scopes: node.scopes } : { topic: node.topic || undefined, subtopic: node.subtopic || undefined };
    try {
      const data = await mcq('/practice/start', {
        method: 'POST',
        body: { subject, ...where, which, count, onlyCse, yearFrom: y.from, yearTo: y.to, order }
      });
      onStarted(data.attemptId);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  const pill = (active) => `px-3.5 py-2 rounded-xl border text-sm font-bold transition-all cursor-pointer ${active ? 'bg-brand text-text-on-accent border-brand' : 'bg-surface border-border-default text-text-secondary hover:border-text-tertiary'}`;
  const mixedTopics = node.scopes ? node.scopes.filter((s) => !s.subtopic).length : 0;
  const mixedSubs = node.scopes ? node.scopes.length - mixedTopics : 0;
  const where = node.scopes
    ? `${[mixedTopics && plural(mixedTopics, 'topic'), mixedSubs && plural(mixedSubs, 'subtopic')].filter(Boolean).join(' + ')} mixed`
    : node.subtopic || node.topic || 'Whole subject';

  return (
    <Modal title={`Practise: ${where}`} onClose={onClose} width="max-w-2xl" footer={
      <>
        <ActionButton tone="ghost" onClick={onClose}>Cancel</ActionButton>
        <ActionButton tone="primary" icon="play" size="lg" disabled={busy} onClick={start}>{busy ? 'Starting…' : 'Start practice'}</ActionButton>
      </>
    }>
      <div className="space-y-5 pb-3">
        {node.topic && node.subtopic && <p className="text-sm text-text-tertiary -mt-1">{subject} › {node.topic}</p>}
        {node.scopes && <p className="text-sm text-text-tertiary -mt-1 line-clamp-2">{node.scopes.map((s) => s.subtopic || s.topic).join(' · ')}</p>}
        {preview > 0 && <div className="text-sm bg-status-info-bg text-status-info-text border border-status-info-text/30 rounded-xl px-4 py-2.5">Free sample: the first {preview} question{preview === 1 ? '' : 's'} of every subtopic. Unlock {P.name} for this subject for all of them.</div>}

        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">What to practise</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {WHICH.map((w) => {
              const n = w.count(node);
              return (
                <button key={w.id} type="button" onClick={() => setWhich(w.id)} className={`text-left flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all ${which === w.id ? 'border-brand bg-accent-soft-bg' : 'border-border-default bg-surface hover:border-text-tertiary'}`}>
                  <span>
                    <span className={`block text-sm font-bold ${which === w.id ? 'text-brand' : 'text-text-primary'}`}>{w.label}</span>
                    <span className="block text-xs text-text-tertiary">{w.hint}</span>
                  </span>
                  {n != null && <span className="text-sm font-extrabold text-text-secondary">{n}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">How many</p>
            <div className="flex flex-wrap gap-2">{[10, 20, 50, 100].map((n) => <button key={n} type="button" className={pill(count === n)} onClick={() => setCount(n)}>{n}</button>)}</div>
          </div>
          {which !== 'weak' && (
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">Order</p>
              <div className="flex flex-wrap gap-2">{[['file', 'In order'], ['random', 'Shuffle'], ['recent', 'Newest first']].map(([id, l]) => <button key={id} type="button" className={pill(order === id)} onClick={() => setOrder(id)}>{l}</button>)}</div>
            </div>
          )}
        </div>

        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">Filter</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={pill(onlyCse)} onClick={() => setOnlyCse((v) => !v)} aria-pressed={onlyCse}>{onlyCse && <Icon name="check" className="w-3.5 h-3.5 inline mr-1" />}Only UPSC CSE (Prelims) questions</button>
            {YEARS.map((y) => <button key={y.id} type="button" className={pill(years === y.id)} onClick={() => setYears(y.id)}>{y.label}</button>)}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// Search the subject's questions by words in the question or its options; tick results and practise them
function SearchPanel({ subject, onClose, onStarted }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const text = q.trim();
  const tooShort = text.replace(/\s/g, '').length < 2;

  useEffect(() => {
    if (tooShort) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      mcq(`/practice/search?subject=${encodeURIComponent(subject)}&q=${encodeURIComponent(text)}`)
        .then((d) => { if (!cancelled) { setData(d); setPicked(new Set()); } })
        .catch((err) => { if (!cancelled) setData({ error: errorMessage(err) }); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [text, tooShort, subject]);

  const shown = tooShort ? null : data;
  const results = shown?.results || [];
  const ids = picked.size ? results.filter((r) => picked.has(r._id)).map((r) => r._id) : results.map((r) => r._id);
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const start = async () => {
    setBusy(true);
    try {
      const d = await mcq('/practice/start', { method: 'POST', body: { subject, questionIds: ids.slice(0, 100), label: `Search: ${q.trim()}` } });
      onStarted(d.attemptId);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Search ${subject} questions`} onClose={onClose} width="max-w-3xl" footer={
      <>
        <span className="text-xs text-text-tertiary mr-auto">{results.length ? (picked.size ? `${picked.size} ticked` : `All ${results.length}${shown?.more ? '+' : ''} results`) : 'Words from the question or its options'}</span>
        <ActionButton tone="ghost" onClick={onClose}>Close</ActionButton>
        <ActionButton tone="primary" icon="play" disabled={!results.length || busy} onClick={start}>{busy ? 'Starting…' : `Practise ${picked.size ? 'ticked' : 'these'} (${Math.min(ids.length, 100)})`}</ActionButton>
      </>
    }>
      <div className="flex flex-col gap-3 pb-3">
        <label className="flex items-center gap-2 rounded-xl border border-border-default bg-page px-3 py-2.5 focus-within:border-brand">
          <Icon name="search" className="w-4 h-4 text-text-tertiary" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Dandi march, Pala dynasty, Western Ghats" className="flex-1 bg-transparent text-sm text-text-primary focus:outline-none" />
          {loading && !tooShort && <span className="text-xs text-text-tertiary">Searching…</span>}
        </label>
        {shown?.error && <p className="text-sm text-status-danger-text">{shown.error}</p>}
        {shown && !shown.error && !results.length && <p className="text-sm text-text-tertiary py-6 text-center">No question has all of these words. Try fewer or different words.</p>}
        <ul className="divide-y divide-border-subtle">
          {results.map((r) => (
            <li key={r._id}>
              <label className="flex items-start gap-3 py-2.5 cursor-pointer">
                <input type="checkbox" checked={picked.has(r._id)} onChange={() => toggle(r._id)} className="mt-1 accent-[var(--accent)]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-text-primary leading-relaxed">{r.question}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-tertiary">
                    <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                    {r.topic} › {r.subtopic}{r.sourceLabel ? ` · ${r.sourceLabel}` : ''}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {shown?.more && <p className="text-xs text-text-tertiary">Showing the first 60. Add a word to narrow it down.</p>}
      </div>
    </Modal>
  );
}

function Big({ label, value, hint, tone }) {
  return (
    <div className="rounded-xl bg-sunken p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-text-tertiary">{label}</p>
      <p className={`text-xl font-display font-extrabold mt-0.5 ${tone || 'text-text-primary'}`}>{value}</p>
      {hint && <p className="text-xs text-text-tertiary">{hint}</p>}
    </div>
  );
}

// How one subtopic (or a whole topic) is going: level, first try vs now, speed vs others, session by session
function ReportCard({ subject, node, onClose, onPractise }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    const qs = `topic=${encodeURIComponent(node.topic)}${node.subtopic ? `&subtopic=${encodeURIComponent(node.subtopic)}` : ''}`;
    mcq(`/practice/subjects/${encodeURIComponent(subject)}/report?${qs}`)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); });
    return () => { cancelled = true; };
  }, [subject, node.topic, node.subtopic]);

  const title = node.subtopic || node.topic;
  return (
    <Modal title={`Report card: ${title}`} onClose={onClose} width="max-w-2xl" footer={data && (
      <>
        {data.mistakes > 0 && <ActionButton icon="target" onClick={() => onPractise({ ...node, which: 'mistakes' })}>Fix {data.mistakes} mistake{data.mistakes === 1 ? '' : 's'}</ActionButton>}
        <ActionButton tone="primary" icon="play" onClick={() => onPractise(node)}>{data.seen < data.questions ? 'Continue' : 'Practise again'}</ActionButton>
      </>
    )}>
      {error && <p className="text-sm text-status-danger-text pb-4">{error}</p>}
      {!data && !error && <div className="flex justify-center py-10"><LoadingSpinner text="Loading..." /></div>}
      {data && (
        <div className="flex flex-col gap-4 pb-4">
          <p className="text-sm text-text-tertiary -mt-1">{subject}{node.subtopic ? ` › ${node.topic}` : ''} · {data.questions} questions{data.cse ? ` · ${data.cse} from UPSC CSE` : ''}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={MASTERY_TONE[data.level]}>{data.level}</Chip>
            {data.masteredAt && data.level === 'Mastered' && <span className="text-sm text-status-success-text font-bold">Mastered on {formatDate(data.masteredAt)}</span>}
            {data.masteredAt && data.level !== 'Mastered' && <span className="text-sm text-text-tertiary">First mastered on {formatDate(data.masteredAt)}; recent mistakes pulled it back</span>}
            {data.subtopics != null && <span className="text-sm text-text-secondary">{data.subtopicsMastered} of {data.subtopics} subtopics mastered</span>}
          </div>
          <div>
            <MasteryBar seen={data.seen} mastered={data.mastered} total={data.questions} />
            <div className="flex justify-between mt-1.5"><span className="text-xs text-text-tertiary">{data.seen} of {data.questions} practised · {data.mastered} locked in</span><MasteryLegend /></div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Big label="First try" value={data.firstTryAccuracy != null ? `${data.firstTryAccuracy}%` : '—'} hint="right the first time" />
            <Big label="Now" value={data.accuracyNow != null ? `${data.accuracyNow}%` : '—'} hint="right on the last try" tone={data.accuracyNow != null && data.firstTryAccuracy != null && data.accuracyNow > data.firstTryAccuracy ? 'text-status-success-text' : undefined} />
            <Big label="Your time" value={data.avgSeconds != null ? `${data.avgSeconds}s` : '—'} hint={data.othersAvgSeconds != null ? `others: ${data.othersAvgSeconds}s` : 'per question'} />
            <Big label="To do" value={data.mistakes + data.due} hint={`${data.mistakes} mistakes · ${data.due} due`} tone={data.mistakes + data.due ? 'text-status-warning-text' : undefined} />
          </div>
          {data.sessions.length > 0 && (
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-2">Session by session (accuracy here)</p>
              <div className="flex items-end gap-1.5 h-28 border-b border-border-default">
                {data.sessions.slice(-16).map((s) => (
                  <div key={s.attemptId} className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0" title={`${formatDate(s.at)}: ${s.correct}/${s.answered} right`}>
                    <span className="text-[10px] text-text-tertiary">{Math.round(s.accuracy)}%</span>
                    <div className={`w-full max-w-8 rounded-t ${s.accuracy >= 80 ? 'bg-status-success-text' : s.accuracy >= 50 ? 'bg-brand' : 'bg-status-warning-text'}`} style={{ height: `${Math.max(4, s.accuracy * 0.75)}%` }} />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-[11px] text-text-tertiary mt-1"><span>{formatDate(data.sessions[Math.max(0, data.sessions.length - 16)].at)}</span><span>{formatDate(data.sessions[data.sessions.length - 1].at)}</span></div>
            </div>
          )}
          {!data.seen && <p className="text-sm text-text-secondary">Nothing practised here yet. Start, and this card fills in.</p>}
        </div>
      )}
    </Modal>
  );
}

function Counts({ n }) {
  const imp = IMPORTANCE[n.importance];
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Chip>{n.questions} Q</Chip>
      {n.cse > 0 && <Chip tone="brand" className="whitespace-nowrap">CSE ×{n.cse}</Chip>}
      {imp?.label && <Chip tone={imp.tone}>{imp.label}</Chip>}
      {n.due > 0 && <Chip tone="info"><Icon name="repeat" className="w-3 h-3" />{n.due}</Chip>}
    </span>
  );
}

function Progress({ n }) {
  return (
    <div className="flex-1 min-w-0">
      <div className="flex justify-between text-xs text-text-tertiary mb-1 gap-2">
        <span>{n.seen}/{n.questions}{n.mastered ? <> · <b className="text-status-success-text">{n.mastered} locked in</b></> : ''}</span>
        <span>{n.accuracy != null ? `${n.accuracy}%` : ''}</span>
      </div>
      <MasteryBar seen={n.seen} mastered={n.mastered || 0} total={n.questions} size="sm" />
    </div>
  );
}

const keyOf = (topic, subtopic) => `${topic}\u0000${subtopic}`;

export default function AbhyasSubject({ subject, user, initialTopic, onBack, onStarted }) {
  const toast = useToast();
  const [tree, setTree] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(() => new Set(initialTopic ? [initialTopic] : []));
  const [sheet, setSheet] = useState(null);
  const [report, setReport] = useState(null);
  const [searching, setSearching] = useState(false);
  const [buying, setBuying] = useState(false);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [mixing, setMixing] = useState(false);
  const [picked, setPicked] = useState(() => new Set());

  useEffect(() => {
    let cancelled = false;
    Promise.all([mcq(`/practice/subjects/${encodeURIComponent(subject)}/tree`), mcq('/purchase-requests').catch(() => [])])
      .then(([t, r]) => {
        if (cancelled) return;
        setTree(t);
        setRequests(Array.isArray(r) ? r : []);
        if (!initialTopic && t.topics.length) setOpen(new Set([t.topics[0].topic]));
      })
      .catch((err) => { if (!cancelled) setError(errorMessage(err, 'Could not load topics.')); });
    return () => { cancelled = true; };
  }, [subject, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const topics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!tree) return [];
    if (!q) return tree.topics;
    return tree.topics
      .map((t) => (t.topic.toLowerCase().includes(q) ? t : { ...t, subtopics: t.subtopics.filter((s) => s.subtopic.toLowerCase().includes(q)) }))
      .filter((t) => t.topic.toLowerCase().includes(q) || t.subtopics.length);
  }, [tree, query]);

  if (error) return <div className="max-w-3xl mx-auto p-6"><ErrorBanner onRetry={() => { setError(''); setReload((k) => k + 1); }}>{error}</ErrorBanner></div>;
  if (!tree) return <div className="flex items-center justify-center min-h-[60vh]"><LoadingSpinner text="Loading topics..." /></div>;

  const { access, totals } = tree;
  const locked = !access.owned;
  const canSample = locked && access.previewCount > 0;
  const price = access.pricing ? (access.pricing.useDiscount ? access.pricing.discountedPrice : access.pricing.price) : null;
  const pending = requests.find((r) => r.purchaseType === 'subject' && requestIsFor(r, 'practice') && r.subject === subject && r.status === 'pending');
  const whole = { topic: '', subtopic: '', questions: totals.questions, seen: totals.seen, wrong: totals.wrong, due: totals.due };
  // Locked with no free sample: open the payment, or say why nothing can start yet
  const openSheet = (node) => {
    if (locked && !canSample) {
      if (pending) return toast.info('Your payment is waiting for verification. This subject opens as soon as it is verified.');
      if (price == null) return toast.info(`${subject} is not on sale yet. Check back soon.`);
      return setBuying(true);
    }
    setSheet(node);
  };
  const toggle = (name) => setOpen((s) => { const n = new Set(s); if (n.has(name)) n.delete(name); else n.add(name); return n; });

  // Mixing: tick subtopics (or a whole topic) and practise them in one session
  const pickSub = (t, s) => setPicked((set) => { const n = new Set(set); const k = keyOf(t, s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const pickTopic = (t) => setPicked((set) => {
    const n = new Set(set);
    const keys = t.subtopics.map((s) => keyOf(t.topic, s.subtopic));
    const all = keys.every((k) => n.has(k));
    for (const k of keys) { if (all) n.delete(k); else n.add(k); }
    return n;
  });
  const pickedNodes = tree.topics.flatMap((t) => t.subtopics.filter((s) => picked.has(keyOf(t.topic, s.subtopic))).map((s) => ({ topic: t.topic, ...s })));
  const mixNode = pickedNodes.reduce((m, s) => ({ ...m, questions: m.questions + s.questions, seen: m.seen + s.seen, wrong: m.wrong + s.wrong, due: m.due + s.due }), { questions: 0, seen: 0, wrong: 0, due: 0 });
  const startMix = () => {
    // A topic with every subtopic ticked goes as the whole topic
    const scopes = [];
    for (const t of tree.topics) {
      const subs = t.subtopics.filter((s) => picked.has(keyOf(t.topic, s.subtopic)));
      if (!subs.length) continue;
      if (subs.length === t.subtopics.length) scopes.push({ topic: t.topic });
      else for (const s of subs) scopes.push({ topic: t.topic, subtopic: s.subtopic });
    }
    openSheet({ ...mixNode, scopes });
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-10 flex flex-col gap-6 pb-28">
      <div>
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-bold text-text-secondary hover:text-brand mb-3 cursor-pointer"><Icon name="arrowLeft" className="w-4 h-4" /> {P.name}</button>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-default pb-5">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-display font-extrabold text-text-primary tracking-tight">{subject}</h1>
            <p className="text-base text-text-secondary mt-1.5">{totals.questions.toLocaleString()} questions in {tree.topics.length} topics and {totals.subtopics} subtopics</p>
            <div className="mt-3 max-w-xl">
              <MasteryBar seen={totals.seen} mastered={totals.mastered} total={totals.questions} />
              <div className="flex flex-wrap justify-between gap-2 mt-1.5 text-xs text-text-tertiary">
                <span>{totals.seen.toLocaleString()} practised ({totals.questions ? Math.round((totals.seen / totals.questions) * 100) : 0}%) · <b className="text-status-success-text">{totals.mastered.toLocaleString()} locked in</b> · {totals.subtopicsMastered} of {totals.subtopics} subtopics mastered</span>
                <MasteryLegend />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {totals.wrong > 0 && !locked && <ActionButton icon="target" onClick={() => setSheet({ ...whole, which: 'mistakes' })}>Mistakes ({totals.wrong})</ActionButton>}
            {!locked && <ActionButton icon="search" onClick={() => setSearching(true)}>Search questions</ActionButton>}
            <ActionButton tone="primary" icon="play" onClick={() => openSheet(whole)}>Practise the whole subject</ActionButton>
          </div>
        </div>
      </div>

      {locked && (
        <div className="bg-accent-soft-bg border border-accent-soft-border rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand mb-1">Unlock {P.name}: {subject}</p>
            <p className="text-base text-text-primary font-semibold leading-snug">
              {pending ? 'Your payment is received and waiting for verification - usually within a few hours.'
                : price != null ? `${UNLOCK_LINE.practice}${canSample ? ` Until then, try the first ${access.previewCount} of every subtopic free.` : ''}`
                  : 'Pricing for this subject is being set up - check back soon.'}
            </p>
          </div>
          {pending ? <Chip tone="warning" className="text-sm px-4 py-2">Pending verification</Chip>
            : price != null && <ActionButton tone="primary" size="lg" icon="lock" onClick={() => setBuying(true)} className="whitespace-nowrap">Unlock — ₹{price}</ActionButton>}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-tertiary">
          <Chip tone="brand">CSE ×n</Chip> UPSC Prelims questions from here
          <Chip tone="danger">Most asked</Chip> top quarter by CSE questions
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button type="button" onClick={() => { setMixing((v) => !v); setPicked(new Set()); }} aria-pressed={mixing} className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-sm font-bold cursor-pointer ${mixing ? 'bg-brand text-text-on-accent border-brand' : 'bg-surface border-border-default text-text-secondary hover:border-brand'}`}>
            <Icon name="shuffle" className="w-4 h-4" /> {mixing ? 'Done mixing' : 'Mix topics'}
          </button>
          <label className="relative flex-1 sm:w-64">
            <Icon name="search" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a topic" className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface border border-border-default text-sm text-text-primary focus:outline-none focus:border-brand" />
          </label>
        </div>
      </div>
      {mixing && <p className="-mt-3 text-sm text-text-secondary">Tick the subtopics (or whole topics) you want in one session, then press <b>Practise together</b>.</p>}

      <div className="flex flex-col gap-3">
        {topics.map((t) => {
          const isOpen = open.has(t.topic) || !!query || mixing;
          const allPicked = t.subtopics.length > 0 && t.subtopics.every((s) => picked.has(keyOf(t.topic, s.subtopic)));
          const somePicked = !allPicked && t.subtopics.some((s) => picked.has(keyOf(t.topic, s.subtopic)));
          return (
            <section key={t.topic} className="bg-surface border border-border-default rounded-2xl overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center gap-3 p-4 md:p-5">
                {mixing && (
                  <input type="checkbox" checked={allPicked} ref={(el) => { if (el) el.indeterminate = somePicked; }} onChange={() => pickTopic(t)} aria-label={`Pick all of ${t.topic}`} className="w-5 h-5 shrink-0 accent-[var(--accent)] cursor-pointer" />
                )}
                <button type="button" onClick={() => toggle(t.topic)} aria-expanded={isOpen} className="flex-1 min-w-0 text-left flex items-start gap-3 cursor-pointer">
                  <Icon name="chevronDown" className={`w-5 h-5 mt-0.5 text-text-tertiary transition-transform shrink-0 ${isOpen ? '' : '-rotate-90'}`} />
                  <span className="min-w-0">
                    <span className="block font-display font-extrabold text-lg text-text-primary leading-snug">{t.topic}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5"><Counts n={t} /><span className="text-xs text-text-tertiary">{t.subtopicsMastered || 0}/{t.subtopics.length} subtopics mastered</span></span>
                  </span>
                </button>
                <div className="flex items-center gap-2 md:w-80">
                  <Progress n={t} />
                  {!mixing && (
                    <>
                      <button type="button" onClick={() => setReport({ topic: t.topic, subtopic: '', ...t, subtopics: undefined })} className="p-2 rounded-lg text-text-tertiary hover:text-brand hover:bg-sunken cursor-pointer" aria-label={`Report card for ${t.topic}`} title="Report card"><Icon name="chart" className="w-4 h-4" /></button>
                      <ActionButton size="sm" tone="soft" icon="play" onClick={() => openSheet({ topic: t.topic, subtopic: '', ...t })}>Practise</ActionButton>
                    </>
                  )}
                </div>
              </div>
              {isOpen && (
                <ul className="border-t border-border-subtle divide-y divide-border-subtle">
                  {t.subtopics.map((s) => (
                    <li key={s.subtopic} className={`flex flex-col md:flex-row md:items-center gap-3 px-4 md:px-5 py-3.5 ${mixing ? 'md:pl-10' : 'md:pl-14'}`}>
                      <div className="flex-1 min-w-0 flex items-start gap-3">
                        {mixing && <input type="checkbox" checked={picked.has(keyOf(t.topic, s.subtopic))} onChange={() => pickSub(t.topic, s.subtopic)} aria-label={`Pick ${s.subtopic}`} className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--accent)] cursor-pointer" />}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-text-primary">{s.subtopic}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Counts n={s} />
                            <Chip tone={MASTERY_TONE[s.mastery]}>{s.mastery}</Chip>
                            {s.lastCse && <span className="text-xs text-text-tertiary">last in CSE {s.lastCse}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 md:w-80">
                        <Progress n={s} />
                        {!mixing && (
                          <>
                            <button type="button" onClick={() => setReport({ topic: t.topic, ...s })} className="p-2 rounded-lg text-text-tertiary hover:text-brand hover:bg-sunken cursor-pointer" aria-label={`Report card for ${s.subtopic}`} title="Report card"><Icon name="chart" className="w-4 h-4" /></button>
                            <ActionButton size="sm" icon="play" onClick={() => openSheet({ topic: t.topic, ...s })}>{s.seen && s.seen < s.questions ? 'Continue' : 'Start'}</ActionButton>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {mixing && (
        <div className="fixed bottom-0 inset-x-0 z-[60] border-t border-border-default bg-surface/95 backdrop-blur shadow-2xl">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text-secondary">
              {pickedNodes.length ? <><b className="text-text-primary">{plural(pickedNodes.length, 'subtopic')}</b> ticked · {mixNode.questions} questions · {Math.max(0, mixNode.questions - mixNode.seen)} new</> : 'Tick subtopics to mix them'}
            </p>
            <div className="flex gap-2">
              {pickedNodes.length > 0 && <ActionButton tone="ghost" onClick={() => setPicked(new Set())}>Clear</ActionButton>}
              <ActionButton tone="primary" icon="play" disabled={!pickedNodes.length} onClick={startMix}>Practise together</ActionButton>
            </div>
          </div>
        </div>
      )}

      {sheet && <StartSheet subject={subject} node={sheet} preview={locked ? access.previewCount : 0} onClose={() => setSheet(null)} onStarted={onStarted} />}
      {searching && <SearchPanel subject={subject} onClose={() => setSearching(false)} onStarted={onStarted} />}
      {report && <ReportCard subject={subject} node={report} onClose={() => setReport(null)} onPractise={(node) => { setReport(null); openSheet(node); }} />}
      {buying && (
        <RazorpayCheckout
          title={subjectCheckoutTitle(subject, 'practice')}
          item={{ kind: checkoutKind('practice'), subject }}
          onPaid={() => setReload((k) => k + 1)}
          onClose={() => setBuying(false)}
          telegramMessage={subjectTelegramMessage(user, subject, 'practice')}
          telegramTrackEndpointBase="/api/mcq/purchase-requests"
        />
      )}
    </div>
  );
}
