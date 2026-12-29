/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import {
  adminSets, adminUpload, adminUpdateSet, adminDeleteSet, adminRun, adminStop, adminTopics, adminUpdateTopic, OTHER,
} from '../lib/testNotesApi';

// Admin → Test Notes. Upload a test's notes (Word): it is split into its numbered topics, then the
// AI files each topic under the subject's syllabus (Manage MCQ → Syllabus) and links the UPSC PYQs
// that test it. Students see a test once it is published. Any chapter or PYQ can be fixed by hand;
// the AI never overwrites a hand fix.

const inputClass = 'bg-sunken border border-border-default focus:border-brand text-text-primary rounded-xl px-3 py-2 text-xs focus:outline-none';
const btnPrimary = 'px-4 py-2 bg-brand hover:bg-brand-hover disabled:opacity-50 text-text-on-accent rounded-xl text-xs font-bold cursor-pointer disabled:cursor-not-allowed';
const btnGhost = 'px-3 py-1.5 bg-surface border border-border-default hover:bg-surface-raised text-text-secondary rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50';

const jobLabel = (job) => {
  if (!job) return '';
  const step = job.step === 'place' ? 'Filing topics under the syllabus' : job.step === 'pyqs' ? 'Linking PYQs' : 'Starting';
  if (job.state === 'running') return `${step}… ${job.done}/${job.total}`;
  if (job.state === 'failed') return `Failed: ${job.error}`;
  if (job.state === 'stopped') return 'Stopped';
  return `Done: ${job.placed} placed, ${job.linked} PYQ links`;
};

export default function AdminTestNotes() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [openSet, setOpenSet] = useState(null);

  const load = useCallback(() => adminSets().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  // Poll while any AI job runs.
  const running = data?.sets.some((s) => s.job?.state === 'running');
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [running, load]);

  if (!data && !error) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <header>
        <h1 className="text-2xl font-display font-semibold text-text-primary">Test Notes</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Upload each test's notes file. Topics are filed under the syllabus and get their UPSC PYQs. Separate from the Master File.
        </p>
      </header>
      {error && <p className="p-3 bg-status-danger-bg text-status-danger-text rounded-xl text-xs font-semibold">{error}</p>}
      {data && (
        <>
          {!data.aiReady && (
            <p className="p-3 bg-status-warning-bg text-status-warning-text rounded-xl text-xs font-semibold">
              No AI key is configured on the server, so topics can be uploaded but not filed or linked to PYQs.
            </p>
          )}
          <UploadCard syllabi={data.syllabi} onDone={load} />
          <div className="space-y-3">
            {data.sets.length === 0 && <p className="text-sm text-text-tertiary">No tests uploaded yet.</p>}
            {data.sets.map((s) => (
              <SetRow
                key={s._id}
                s={s}
                chapters={data.syllabi.find((x) => x.subject === s.subject)?.chapters || []}
                open={openSet === s._id}
                onToggle={() => setOpenSet(openSet === s._id ? null : s._id)}
                onChanged={load}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function UploadCard({ syllabi, onDone }) {
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!subject && syllabi.length) setSubject(syllabi.find((s) => s.subject === 'Economy')?.subject || syllabi[0].subject);
  }, [syllabi, subject]);

  // "Test07_Notes (9).docx" → "Test 07"
  const pickFile = (f) => {
    setFile(f);
    const m = f?.name.match(/test\s*[_-]?\s*(\d+)/i);
    if (f && !title) setTitle(m ? `Test ${m[1].padStart(2, '0')}` : f.name.replace(/\.docx$/i, ''));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!subject || !title.trim() || !file) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await adminUpload({ subject, title: title.trim(), file });
      setMsg(`${r.topics} topics read.${r.jobError ? ` AI not started: ${r.jobError}` : ' The AI is filing them now.'}`);
      setTitle('');
      setFile(null);
      e.target.reset();
      onDone();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-surface border border-border-default rounded-2xl p-5 space-y-3">
      <p className="text-sm font-bold text-text-primary">Upload a test's notes</p>
      {syllabi.length === 0 ? (
        <p className="text-xs text-status-warning-text">Upload a subject syllabus first (Manage MCQ → Syllabus). Topics are filed under it.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass}>
            {syllabi.map((s) => <option key={s.subject} value={s.subject}>{s.subject}</option>)}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder='Test name, e.g. "Test 07"' className={`${inputClass} w-48`} />
          <input type="file" accept=".docx" onChange={(e) => pickFile(e.target.files?.[0] || null)} className="text-xs text-text-secondary" />
          <button disabled={busy || !file || !title.trim()} className={btnPrimary}>{busy ? 'Uploading…' : 'Upload'}</button>
        </div>
      )}
      <p className="text-[11px] text-text-tertiary">
        Each topic starts on its own line as "1. Title", "2. Title"…, with ● / ➢ / – points under it.
      </p>
      {msg && <p className="text-xs font-semibold text-text-secondary">{msg}</p>}
    </form>
  );
}

function SetRow({ s, chapters, open, onToggle, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const running = s.job?.state === 'running';

  const act = async (fn) => {
    setBusy(true);
    setErr('');
    try { await fn(); onChanged(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="bg-surface border border-border-default rounded-2xl">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button onClick={onToggle} className="text-left min-w-0 flex-1 cursor-pointer">
          <p className="text-sm font-bold text-text-primary">
            {open ? '▾' : '▸'} {s.title}
            <span className="ml-2 text-[11px] font-semibold text-text-tertiary">{s.subject} · {s.fileName}</span>
          </p>
          <p className="text-[11px] text-text-tertiary mt-0.5">
            {s.topics} topics · {s.topics - s.unplaced - s.other} in chapters · {s.other} other
            {s.unplaced > 0 && <span className="text-status-warning-text"> · {s.unplaced} not placed</span>}
            {' '}· {s.pyqs} PYQs on {s.withPyqs} topics
          </p>
          {s.job && <p className={`text-[11px] font-semibold mt-0.5 ${s.job.state === 'failed' ? 'text-status-danger-text' : 'text-brand'}`}>{jobLabel(s.job)}</p>}
        </button>
        <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary cursor-pointer">
          <input type="checkbox" checked={s.isPublished} disabled={busy} onChange={(e) => act(() => adminUpdateSet(s._id, { isPublished: e.target.checked }))} />
          Published
        </label>
        {running ? (
          <button disabled={busy} onClick={() => act(() => adminStop(s._id))} className={btnGhost}>Stop</button>
        ) : (
          <>
            <button disabled={busy} onClick={() => act(() => adminRun(s._id, { steps: 'all' }))} className={btnGhost} title="File unplaced topics, then link PYQs to topics that have none checked yet">Run AI</button>
            <button disabled={busy} onClick={() => act(() => adminRun(s._id, { steps: 'pyqs', redo: true }))} className={btnGhost} title="Redo the PYQ links (keeps the ones you set by hand)">Redo PYQs</button>
          </>
        )}
        <button
          disabled={busy}
          onClick={() => window.confirm(`Delete ${s.title} and its ${s.topics} topics?`) && act(() => adminDeleteSet(s._id))}
          className={`${btnGhost} text-status-danger-text`}
        >
          Delete
        </button>
      </div>
      {err && <p className="px-4 pb-2 text-xs text-status-danger-text">{err}</p>}
      {open && <TopicTable setId={s._id} chapters={chapters} refreshKey={`${s.job?.state}-${s.job?.done}`} />}
    </div>
  );
}

function TopicTable({ setId, chapters, refreshKey }) {
  const [topics, setTopics] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => adminTopics(setId).then((d) => setTopics(d.topics)).catch((e) => setErr(e.message)), [setId]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const update = async (id, patch) => {
    setErr('');
    try { await adminUpdateTopic(id, patch); load(); } catch (e) { setErr(e.message); }
  };

  if (!topics) return <div className="py-6 flex justify-center"><LoadingSpinner /></div>;
  return (
    <div className="border-t border-border-default divide-y divide-border-default">
      {err && <p className="px-4 py-2 text-xs text-status-danger-text">{err}</p>}
      {topics.map((t) => (
        <div key={t._id} className={`px-4 py-2.5 ${t.hidden ? 'opacity-50' : ''}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-text-tertiary w-7 tabular-nums">{t.number}.</span>
            <span className="text-sm font-semibold text-text-primary flex-1 min-w-[12rem]">{t.title}</span>
            <select
              value={t.chapter}
              onChange={(e) => update(t._id, { chapter: e.target.value })}
              className={`${inputClass} max-w-[16rem] ${t.chapter === '' ? 'border-status-warning-text' : ''}`}
            >
              <option value="">— not placed —</option>
              {chapters.map((c) => <option key={c.key} value={c.key}>{c.number}. {c.title}</option>)}
              <option value={OTHER}>Current Affairs & Other</option>
            </select>
            <span className="text-[10px] font-bold uppercase text-text-tertiary w-16">
              {t.placedBy === 'admin' ? 'by you' : t.placedBy === 'ai' ? `AI ${t.confidence != null ? Math.round(t.confidence * 100) + '%' : ''}` : ''}
            </span>
            <button onClick={() => update(t._id, { hidden: !t.hidden })} className={btnGhost}>{t.hidden ? 'Show' : 'Hide'}</button>
          </div>
          {t.pyqs.length > 0 && (
            <ul className="mt-1.5 ml-9 space-y-1">
              {t.pyqs.map((q) => (
                <li key={q._id} className="flex items-start gap-2 text-[11.5px] text-text-secondary">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">{q.examSource || 'PYQ'}</span>
                  <span className="flex-1">{q.text}</span>
                  <button
                    onClick={() => update(t._id, { pyqs: t.pyqs.filter((x) => x._id !== q._id).map((x) => x._id) })}
                    className="text-status-danger-text font-bold cursor-pointer"
                    title="Remove this PYQ from the topic"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {t.pyqs.length === 0 && t.pyqsDone && t.chapter && t.chapter !== OTHER && (
            <p className="mt-1 ml-9 text-[11px] text-text-tertiary">No matching PYQ{t.pyqBy === 'admin' ? ' (cleared by you)' : ''}</p>
          )}
        </div>
      ))}
    </div>
  );
}
