import { useState, useEffect, useCallback } from 'react';
import { mcq, errorMessage, formatDate } from '../lib/mcqApi';
import { useToast } from '../components/Toast';
import Icon from '../components/mcq/Icon';
import { ActionButton, Chip, Modal } from '../components/mcq/ui';
import QuestionBody, { ExplanationPanel } from '../components/mcq/QuestionBody';
import { PRODUCTS } from '../lib/mcqProducts';
import { KASAUTI_LIVE, KASAUTI_IN_ADMIN, useAbhyasLive, setAbhyasLive } from '../lib/features';

// Admin screens added with the Word-file overhaul:
//   Word files      upload -> check report -> import (to the Abhyas question bank, or as one Kasauti full test)
//   Question bank   browse, fix, retire and sign off questions
//   Kasauti tests   full tests from Word files; (switched off) building tests from questions set aside in the bank
//   Pricing         Abhyas and Kasauti priced separately per subject, plus Abhyas's free sample

// KASAUTI_IN_ADMIN (lib/features.js) is false for now: Kasauti is hidden in Manage MCQ, so Word files only offers
// the Abhyas question bank and Pricing shows only Abhyas prices. Set it to true to bring the Kasauti parts back.

// Every question-bank question is in Abhyas for now; Kasauti gets its own questions as separate Word files.
// The tools that set bank questions aside for Kasauti (and build tests from them) stay in the code, hidden.
const KASAUTI_FROM_BANK = false;

const input = 'w-full bg-page border border-border-default hover:border-text-tertiary focus:border-brand text-text-primary rounded-lg px-3 py-2 text-sm transition-all';
const label = 'block text-xs font-bold text-text-secondary mb-1';

async function uploadForm(path, form) {
  let res;
  try {
    res = await fetch(`/api/mcq${path}`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }, body: form });
  } catch {
    throw new Error('Could not reach the server. Check your connection.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new Error(data?.error || `Upload failed (${res.status}).`);
  return data;
}

function Tile({ value, text, tone }) {
  const color = { good: 'text-status-success-text', bad: 'text-status-danger-text', warn: 'text-status-warning-text', brand: 'text-brand' }[tone] || 'text-text-primary';
  return (
    <div className="bg-sunken border border-border-default rounded-xl px-3.5 py-3">
      <p className={`text-xl font-extrabold leading-none ${color}`}>{value}</p>
      <p className="text-[11px] font-semibold text-text-tertiary mt-1.5">{text}</p>
    </div>
  );
}

function SampleQuestion({ s }) {
  return (
    <div className="border border-border-default rounded-xl p-4 flex flex-col gap-3 bg-surface">
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-tertiary">
        <span className="font-bold">Q{s.number}</span><span>{s.topic} › {s.subtopic}</span>
        {s.source && <Chip tone={/^Expected/i.test(s.source) ? 'warning' : 'brand'}>{s.source}</Chip>}
        {s.hasImage && <Chip>has picture</Chip>}
      </div>
      <QuestionBody q={{ questionText: s.questionText, format: s.format, images: [] }} size="sm" />
      <div className="flex flex-col gap-1.5">
        {s.options.map((o) => (
          <div key={o.label} className={`text-sm rounded-lg border px-3 py-1.5 ${o.label === s.correctOption ? 'border-status-success-text/60 bg-status-success-bg text-text-primary font-semibold' : 'border-border-default text-text-secondary'}`}>
            <b>{o.label}.</b> {o.text}
          </div>
        ))}
      </div>
      <ExplanationPanel explanation={s.explanation} verified={s.verified} alsoAsked={s.alsoAsked} examSource={s.source} compact />
    </div>
  );
}

const SEVERITY_TONE = { error: 'danger', warn: 'warning', info: 'neutral' };

function CheckReport({ report }) {
  const [showProblems, setShowProblems] = useState('warn');
  const c = report.counts;
  const problems = report.problems.filter((p) => showProblems === 'all' || p.issues.some((i) => i.severity === showProblems || (showProblems === 'warn' && i.severity === 'error')));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <Tile value={c.total} text="questions in file" />
        <Tile value={c.importable} text="will be imported" tone="good" />
        <Tile value={c.error} text="errors (skipped)" tone={c.error ? 'bad' : undefined} />
        <Tile value={c.warn} text="with warnings" tone={c.warn ? 'warn' : undefined} />
        <Tile value={c.skipped} text="exact repeats merged" />
        <Tile value={c.fixed} text="auto-repaired" tone="brand" />
        <Tile value={report.verified} text="key verified" />
        <Tile value={report.images} text="pictures" />
      </div>

      {report.compare && (
        <div className="rounded-xl border border-border-default p-4">
          <p className="text-sm font-extrabold text-text-primary mb-2">Compared with what is live now ({report.compare.existing} active questions in “{report.part}”)</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <Chip tone="success">+{report.compare.added} new</Chip>
            <Chip>{report.compare.unchanged} unchanged</Chip>
            {report.compare.keyChanged > 0 && <Chip tone="warning">{report.compare.keyChanged} answer key changed</Chip>}
            {report.compare.revived > 0 && <Chip tone="info">{report.compare.revived} brought back</Chip>}
            {report.compare.retired > 0 && <Chip tone="danger">{report.compare.retired} will be retired (not in this file)</Chip>}
          </div>
          {report.compare.retired > 0 && <p className="text-xs text-text-tertiary mt-2">Retired questions are hidden from students but kept, with their attempts and stats. Re-uploading a file that has them brings them back.</p>}
        </div>
      )}

      {report.fileIssues.length > 0 && (
        <div className="rounded-xl border border-status-warning-text/30 bg-status-warning-bg p-4">
          <p className="text-sm font-extrabold text-status-warning-text mb-1.5">About the file</p>
          <ul className="list-disc pl-5 text-sm text-text-secondary space-y-1">
            {report.fileIssues.map((f, i) => <li key={i}>{f.message || f}</li>)}
          </ul>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border-default p-4">
          <p className="text-sm font-extrabold text-text-primary mb-2">Topics ({report.topics.length})</p>
          <div className="max-h-64 overflow-y-auto flex flex-col gap-1">
            {report.topics.map((t) => (
              <div key={t.name} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-text-secondary truncate">{t.order}. {t.name} <span className="text-text-tertiary">· {t.subtopics?.length || 0} subtopics</span></span>
                <span className={`shrink-0 font-bold tabular-nums ${t.declaredCount != null && t.declaredCount !== t.count ? 'text-status-warning-text' : 'text-text-primary'}`}>
                  {t.count}{t.declaredCount != null && t.declaredCount !== t.count ? ` (heading says ${t.declaredCount})` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border-default p-4">
          <p className="text-sm font-extrabold text-text-primary mb-2">Question types</p>
          <div className="flex flex-wrap gap-2">{report.formats.map((f) => <Chip key={f.format}>{f.label}: {f.count}</Chip>)}</div>
          <p className="text-sm text-text-secondary mt-3">{report.cse} asked in UPSC CSE · the rest from CDS, NDA, CAPF and other UPSC exams, or marked Expected.</p>
        </div>
      </div>

      {report.problems.length > 0 && (
        <div className="rounded-xl border border-border-default p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-sm font-extrabold text-text-primary">Questions to look at ({report.problems.length})</p>
            <div className="flex gap-1.5">
              {[['warn', 'Errors & warnings'], ['info', 'Merged repeats'], ['all', 'Everything incl. repairs']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setShowProblems(k)} className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${showProblems === k ? 'bg-brand text-text-on-accent' : 'bg-sunken text-text-secondary'}`}>{l}</button>
              ))}
            </div>
          </div>
          <div className="max-h-96 overflow-y-auto flex flex-col divide-y divide-border-subtle">
            {problems.map((p) => (
              <div key={p.number} className="py-2.5 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <b className="text-text-primary">Q{p.number}</b>
                  <span className="text-text-tertiary truncate">{p.topic} › {p.subtopic}</span>
                  {!p.importable && <Chip tone="danger">not imported</Chip>}
                </div>
                <p className="text-sm text-text-secondary">{p.preview}</p>
                <div className="flex flex-wrap gap-1.5">
                  {p.issues.map((i, k) => <Chip key={k} tone={SEVERITY_TONE[i.severity]}>{i.message}</Chip>)}
                  {showProblems === 'all' && p.fixes.map((f, k) => <Chip key={`f${k}`} tone="brand">repaired: {f}</Chip>)}
                </div>
              </div>
            ))}
            {problems.length === 0 && <p className="text-sm text-text-tertiary py-2">Nothing in this view.</p>}
          </div>
        </div>
      )}

      {report.samples?.length > 0 && (
        <div>
          <p className="text-sm font-extrabold text-text-primary mb-2">How students will see the first questions</p>
          <div className="grid lg:grid-cols-2 gap-3">{report.samples.slice(0, 2).map((s) => <SampleQuestion key={s.number} s={s} />)}</div>
        </div>
      )}
    </div>
  );
}

export function WordFilesTab({ refreshTests }) {
  const toast = useToast();
  const [target, setTarget] = useState('bank');
  const [file, setFile] = useState(null);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('120');
  const [cutoff, setCutoff] = useState('');
  const [busy, setBusy] = useState('');
  const [report, setReport] = useState(null);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState({ subjects: [], imports: [] });
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadHistory = useCallback(() => { mcq('/admin/bank/subjects').then(setHistory).catch(() => {}); }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const form = () => {
    const f = new FormData();
    f.append('file', file);
    f.append('target', target);
    if (subject.trim()) f.append('subject', subject.trim());
    if (target === 'test') {
      if (title.trim()) f.append('title', title.trim());
      if (duration) f.append('durationMinutes', duration);
      if (cutoff !== '') f.append('expectedCutoff', cutoff);
    }
    return f;
  };

  const check = async () => {
    if (!file) return;
    setBusy('check'); setReport(null); setResult(null);
    try {
      const r = await uploadForm('/admin/docx/check', form());
      setReport(r);
      if (!subject.trim() && r.subject) setSubject(r.subject);
    } catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };

  const doImport = async () => {
    setConfirmOpen(false);
    setBusy('import');
    try {
      const r = await uploadForm('/admin/docx/import', form());
      setResult(r);
      toast.success('Imported.');
      loadHistory();
      if (r.target === 'test') refreshTests?.();
    } catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };

  const reset = () => { setFile(null); setReport(null); setResult(null); setTitle(''); setCutoff(''); };
  const subjectOptions = [...new Set(history.subjects.map((s) => s.subject))];

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-accent-soft-bg border border-accent-soft-border rounded-2xl p-4 text-sm text-text-secondary leading-relaxed">
        Upload a question file in the new Word format (title, numbered topics, subtopics, <b>Q1.</b> questions with tag, options, Answer and Explanation).
        Nothing is saved until you press <b>Import</b>: first you get a full check of the file.
        <br />Uploading the same file again later updates questions instead of duplicating them, so corrected files can simply be re-uploaded.
      </div>

      {/* Where the file goes. While Kasauti is hidden in the admin panel (KASAUTI_IN_ADMIN = false) the only
          choice is the Abhyas question bank, so the chooser is not shown at all. */}
      {KASAUTI_IN_ADMIN && <div className="grid sm:grid-cols-2 gap-3">
        {[
          ['bank', `Question bank (${PRODUCTS.practice.name})`, 'Questions go into topic-wise practice. Sectional tests can be built from them.', 'target'],
          ['test', `One full test (${PRODUCTS.tests.name})`, 'The whole file becomes one timed test (normally 100 questions), saved unpublished.', 'clock']
        ].map(([id, l, d, icon]) => (
          <button key={id} type="button" onClick={() => { setTarget(id); setReport(null); setResult(null); }} className={`text-left rounded-2xl border-2 p-4 flex gap-3 cursor-pointer ${target === id ? 'border-brand bg-accent-soft-bg' : 'border-border-default bg-surface hover:border-text-tertiary'}`}>
            <Icon name={icon} className={`w-5 h-5 mt-0.5 ${target === id ? 'text-brand' : 'text-text-tertiary'}`} />
            <span><span className="block font-extrabold text-text-primary">{l}</span><span className="block text-xs text-text-secondary mt-0.5">{d}</span></span>
          </button>
        ))}
      </div>}

      <div className="bg-surface border border-border-default rounded-2xl p-5 grid md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <span className={label}>Word file (.docx)</span>
          <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => { setFile(e.target.files?.[0] || null); setReport(null); setResult(null); }} className="block w-full text-sm text-text-secondary file:mr-3 file:px-4 file:py-2 file:rounded-lg file:border-0 file:bg-brand file:text-text-on-accent file:font-bold file:cursor-pointer" />
        </div>
        <label>
          <span className={label}>Subject {target === 'bank' ? '(questions are grouped and priced by this)' : ''}</span>
          <input className={input} list="mcq-bank-subjects" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Leave empty to use the file's title" />
          <datalist id="mcq-bank-subjects">{subjectOptions.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        {target === 'test' && (
          <>
            <label><span className={label}>Test title</span><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Geography Full Test 1" /></label>
            <label><span className={label}>Duration (minutes)</span><input type="number" min="5" className={input} value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
            <label><span className={label}>Expected cut-off marks (optional)</span><input type="number" className={input} value={cutoff} onChange={(e) => setCutoff(e.target.value)} placeholder="e.g. 92" /></label>
          </>
        )}
        <div className="md:col-span-2 flex flex-wrap gap-2.5">
          <ActionButton tone="primary" icon="search" onClick={check} disabled={!file || !!busy}>{busy === 'check' ? 'Checking…' : 'Check file'}</ActionButton>
          {report && !result && (
            <ActionButton tone="soft" icon="check" onClick={() => setConfirmOpen(true)} disabled={!!busy || report.counts.importable === 0}>
              {busy === 'import' ? 'Importing…' : `Import ${report.counts.importable} questions`}
            </ActionButton>
          )}
          {(report || result) && <ActionButton tone="ghost" onClick={reset}>Start over</ActionButton>}
        </div>
      </div>

      {result && (
        <div className="rounded-2xl border border-status-success-text/40 bg-status-success-bg p-5 text-sm text-text-primary flex flex-col gap-1.5">
          <p className="font-extrabold text-status-success-text flex items-center gap-2"><Icon name="check" className="w-5 h-5" /> Imported</p>
          {result.target === 'test' ? (
            <p>Test <b>{result.test.title}</b> created with {result.test.questionCount} questions. It is <b>not published yet</b>: check it in “Create / Manage Tests”, then publish.</p>
          ) : (
            <p>{result.result.created} new, {result.result.updated} updated{result.result.keyChanged ? `, ${result.result.keyChanged} answer keys changed` : ''}{result.result.revived ? `, ${result.result.revived} brought back` : ''}{result.result.retired ? `, ${result.result.retired} retired` : ''}. Students see the changes in {PRODUCTS.practice.name} straight away (if the subject is unlocked or priced).</p>
          )}
        </div>
      )}

      {report && <CheckReport report={report} />}

      {history.imports.length > 0 && (
        <div className="bg-surface border border-border-default rounded-2xl p-5">
          <p className="text-sm font-extrabold text-text-primary mb-3">Recent uploads</p>
          <div className="flex flex-col divide-y divide-border-subtle">
            {history.imports.map((im) => (
              <div key={im._id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold text-text-primary">{im.fileName}</span>
                  <span className="text-text-tertiary"> · {im.target === 'test' ? `${PRODUCTS.tests.name} test${im.test ? `: ${im.test.title}${im.test.isPublished ? '' : ' (unpublished)'}` : ''}` : `${PRODUCTS.practice.name} · ${im.subject}`}</span>
                </span>
                <span className="text-xs text-text-tertiary">
                  {im.result ? Object.entries(im.result).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ') : ''} · {formatDate(im.createdAt)} · {im.uploadedByEmail}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {confirmOpen && report && (
        <Modal
          title="Import this file?"
          onClose={() => setConfirmOpen(false)}
          footer={<><ActionButton tone="secondary" onClick={() => setConfirmOpen(false)}>Cancel</ActionButton><ActionButton tone="primary" icon="check" onClick={doImport}>Import</ActionButton></>}
        >
          <p className="text-sm text-text-secondary leading-relaxed pb-3">
            {target === 'test'
              ? <>This creates an <b>unpublished</b> {PRODUCTS.tests.name} test “{title || `${subject || report.subject} — Full Test`}” with {report.counts.importable} questions.</>
              : <>{report.counts.importable} questions go into the <b>{subject || report.subject}</b> question bank{report.compare ? <> ({report.compare.added} new, {report.compare.keyChanged} key changes, {report.compare.retired} retired)</> : null}. Students see them in {PRODUCTS.practice.name} right away.</>}
            {report.counts.error > 0 && <> {report.counts.error} question(s) with errors are left out.</>}
          </p>
        </Modal>
      )}
    </div>
  );
}

// ---------------- question bank ----------------

// Also used by Manage MCQ > Reported Questions for Abhyas questions (exported below as BankQuestionEditor).
function EditQuestionModal({ q, onClose, onSaved }) {
  const toast = useToast();
  const [text, setText] = useState(q.questionText);
  const [options, setOptions] = useState(q.options.map((o) => ({ ...o })));
  const [correct, setCorrect] = useState(q.correctOption);
  const [explanation, setExplanation] = useState(q.explanation || '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await mcq(`/admin/bank/questions/${q._id}`, { method: 'PATCH', body: { questionText: text, options, correctOption: correct, explanation } });
      toast.success('Saved.');
      onSaved();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Edit Q${q.numberInFile}`} onClose={onClose} width="max-w-3xl"
      footer={<><ActionButton tone="secondary" onClick={onClose}>Cancel</ActionButton><ActionButton tone="primary" icon="check" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</ActionButton></>}>
      <div className="flex flex-col gap-3 pb-3">
        <label><span className={label}>Question (one line per statement / list item)</span><textarea rows={6} className={input} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {options.map((o, i) => (
          <label key={o.label} className="flex items-center gap-2">
            <input type="radio" name="correct" checked={correct === o.label} onChange={() => setCorrect(o.label)} className="accent-brand" title="Correct answer" />
            <b className="w-5 text-sm">{o.label}</b>
            <input className={input} value={o.text} onChange={(e) => setOptions((prev) => prev.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} />
          </label>
        ))}
        <p className="text-xs text-text-tertiary">The selected radio is the correct answer. Changing it is recorded in the question's answer history.</p>
        <label><span className={label}>Explanation (keep the “• ” bullets)</span><textarea rows={8} className={input} value={explanation} onChange={(e) => setExplanation(e.target.value)} /></label>
      </div>
    </Modal>
  );
}

export { EditQuestionModal as BankQuestionEditor };

export function QuestionBankTab() {
  const toast = useToast();
  const [subjects, setSubjects] = useState(null);
  const [subject, setSubject] = useState('');
  const [tree, setTree] = useState(null);
  const [filters, setFilters] = useState({ topic: '', subtopic: '', review: false, retired: false, q: '', pool: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    mcq('/admin/bank/subjects').then((d) => { setSubjects(d.subjects || []); if (d.subjects?.length) setSubject((s) => s || d.subjects[0].subject); }).catch((err) => toast.error(errorMessage(err)));
  }, [toast, reloadKey]);
  useEffect(() => {
    if (!subject) return;
    mcq(`/practice/subjects/${encodeURIComponent(subject)}/tree?pool=all`).then(setTree).catch(() => setTree(null));
  }, [subject]);
  useEffect(() => {
    if (!subject) return undefined;
    let cancelled = false;
    const qs = new URLSearchParams({ subject, page: String(page) });
    if (filters.topic) qs.set('topic', filters.topic);
    if (filters.subtopic) qs.set('subtopic', filters.subtopic);
    if (filters.review) qs.set('review', '1');
    if (filters.retired) qs.set('retired', '1');
    if (filters.q.trim()) qs.set('q', filters.q.trim());
    if (filters.pool) qs.set('pool', filters.pool);
    const t = setTimeout(() => {
      setLoading(true);
      mcq(`/admin/bank/questions?${qs}`).then((d) => { if (!cancelled) setData(d); }).catch((err) => toast.error(errorMessage(err))).finally(() => { if (!cancelled) setLoading(false); });
    }, filters.q ? 300 : 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [subject, filters, page, reloadKey, toast]);

  const setFilter = (k, v) => { setFilters((f) => ({ ...f, [k]: v, ...(k === 'topic' ? { subtopic: '' } : {}) })); setPage(1); };
  const patch = async (q, body, msg) => {
    try { await mcq(`/admin/bank/questions/${q._id}`, { method: 'PATCH', body }); toast.success(msg); setReloadKey((k) => k + 1); }
    catch (err) { toast.error(errorMessage(err)); }
  };

  if (subjects === null) return <p className="text-sm text-text-tertiary">Loading…</p>;
  if (!subjects.length) return <p className="text-sm text-text-tertiary">The question bank is empty. Import a Word file in “Word files” with “Question bank” selected.</p>;
  const topic = tree?.topics?.find((t) => t.topic === filters.topic);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {subjects.map((s) => (
          <button key={s.subject} type="button" onClick={() => { setSubject(s.subject); setFilters({ topic: '', subtopic: '', review: false, retired: false, q: '', pool: '' }); setPage(1); }} className={`text-left rounded-2xl border-2 p-4 cursor-pointer ${subject === s.subject ? 'border-brand bg-accent-soft-bg' : 'border-border-default bg-surface'}`}>
            <p className="font-extrabold text-text-primary">{s.subject}</p>
            <p className="text-xs text-text-tertiary mt-0.5">{s.parts.join(', ')}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Chip tone="success">{s.active} live</Chip>
              <Chip>{s.topicCount} topics</Chip>
              {s.kasautiOnly + s.shared > 0 && <Chip tone="brand">{s.inAbhyas} in {PRODUCTS.practice.name} · {s.kasautiOnly} {PRODUCTS.tests.name} only</Chip>}
              {s.needsReview > 0 && <Chip tone="warning">{s.needsReview} to check</Chip>}
              {s.retired > 0 && <Chip>{s.retired} retired</Chip>}
            </div>
          </button>
        ))}
      </div>

      <div className="bg-surface border border-border-default rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <label><span className={label}>Topic</span>
          <select className={input} value={filters.topic} onChange={(e) => setFilter('topic', e.target.value)}>
            <option value="">All topics</option>
            {(tree?.topics || []).map((t) => <option key={t.topic} value={t.topic}>{t.topic} ({t.questions})</option>)}
          </select>
        </label>
        <label><span className={label}>Subtopic</span>
          <select className={input} value={filters.subtopic} onChange={(e) => setFilter('subtopic', e.target.value)} disabled={!topic}>
            <option value="">All subtopics</option>
            {(topic?.subtopics || []).map((s) => <option key={s.subtopic} value={s.subtopic}>{s.subtopic} ({s.questions})</option>)}
          </select>
        </label>
        {KASAUTI_FROM_BANK && (
          <label><span className={label}>Shown in</span>
            <select className={input} value={filters.pool} onChange={(e) => setFilter('pool', e.target.value)}>
              <option value="">Everywhere</option>
              <option value="abhyas">{PRODUCTS.practice.name} only</option>
              <option value="kasauti">{PRODUCTS.tests.name} only</option>
              <option value="both">Both</option>
            </select>
          </label>
        )}
        <label><span className={label}>Search text</span><input className={input} value={filters.q} onChange={(e) => setFilter('q', e.target.value)} placeholder="words in the question" /></label>
        <div className="flex flex-wrap gap-3 text-sm font-semibold text-text-secondary pb-2">
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" className="accent-brand" checked={filters.review} onChange={(e) => setFilter('review', e.target.checked)} /> Needs checking</label>
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" className="accent-brand" checked={filters.retired} onChange={(e) => setFilter('retired', e.target.checked)} /> Retired</label>
        </div>
      </div>

      <div className="flex items-center justify-between text-sm text-text-tertiary">
        <span>{loading ? 'Loading…' : data ? `${data.total} question${data.total !== 1 ? 's' : ''}` : ''}</span>
        {pages > 1 && (
          <span className="flex items-center gap-2">
            <ActionButton size="sm" tone="secondary" icon="chevronLeft" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>Prev</ActionButton>
            Page {page} / {pages}
            <ActionButton size="sm" tone="secondary" onClick={() => setPage((p) => p + 1)} disabled={page >= pages}>Next</ActionButton>
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3">
        {(data?.questions || []).map((q) => (
          <article key={q._id} className={`bg-surface border rounded-2xl p-4 flex flex-col gap-3 ${q.reviewNotes?.length ? 'border-status-warning-text/50' : 'border-border-default'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-text-tertiary">
                <b className="text-text-primary">Q{q.numberInFile}</b><span>{q.topic} › {q.subtopic}</span>
                {q.sourceLabel && <Chip tone={/^Expected/i.test(q.sourceLabel) ? 'warning' : 'brand'}>{q.sourceLabel}</Chip>}
                {q.verified && <Chip tone="success">key verified</Chip>}
                {KASAUTI_FROM_BANK && q.pool === 'kasauti' && <Chip tone="info">{PRODUCTS.tests.name} only{q.usedInFullTest ? ' · in a full test' : ''}</Chip>}
                {KASAUTI_FROM_BANK && q.pool === 'both' && <Chip tone="info">{PRODUCTS.practice.name} + {PRODUCTS.tests.name}{q.usedInFullTest ? ' · in a full test' : ''}</Chip>}
                {q.stats?.attempts > 0 && <Chip>{q.stats.attempts} answers · {Math.round(((q.stats.correct || 0) / q.stats.attempts) * 100)}% right</Chip>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <ActionButton size="sm" tone="secondary" icon="edit" onClick={() => setEditing(q)}>Edit</ActionButton>
                {q.reviewNotes?.length > 0 && <ActionButton size="sm" tone="soft" icon="check" onClick={() => patch(q, { markChecked: true }, 'Marked as checked.')}>Mark checked</ActionButton>}
                {KASAUTI_FROM_BANK && q.pool === 'abhyas' && q.isActive !== false && <ActionButton size="sm" tone="ghost" onClick={() => patch(q, { pool: 'kasauti' }, `Moved to ${PRODUCTS.tests.name}: hidden from ${PRODUCTS.practice.name}.`)}>Move to {PRODUCTS.tests.name}</ActionButton>}
                {KASAUTI_FROM_BANK && q.pool === 'kasauti' && q.isActive !== false && <ActionButton size="sm" tone="ghost" onClick={() => patch(q, { pool: 'abhyas' }, q.usedInFullTest ? `Moved to ${PRODUCTS.practice.name}. It stays in the full test it is already in.` : `Moved to ${PRODUCTS.practice.name}.`)}>Move to {PRODUCTS.practice.name}</ActionButton>}
                {q.isActive === false
                  ? <ActionButton size="sm" tone="soft" onClick={() => patch(q, { isActive: true }, 'Restored.')}>Restore</ActionButton>
                  : <ActionButton size="sm" tone="ghost" onClick={() => patch(q, { isActive: false }, 'Retired: hidden from students.')}>Retire</ActionButton>}
              </div>
            </div>
            {q.reviewNotes?.length > 0 && <div className="flex flex-wrap gap-1.5">{q.reviewNotes.map((n, i) => <Chip key={i} tone="warning">{n}</Chip>)}</div>}
            <QuestionBody q={q} size="sm" />
            <div className="grid sm:grid-cols-2 gap-1.5">
              {q.options.map((o) => (
                <div key={o.label} className={`text-sm rounded-lg border px-3 py-1.5 ${o.label === q.correctOption ? 'border-status-success-text/60 bg-status-success-bg text-text-primary font-semibold' : 'border-border-default text-text-secondary'}`}><b>{o.label}.</b> {o.text}</div>
              ))}
            </div>
            <details>
              <summary className="text-xs font-bold text-brand cursor-pointer">Explanation</summary>
              <div className="mt-2"><ExplanationPanel explanation={q.explanation} verified={q.verified} alsoAsked={(q.alsoAsked || []).map((s) => s.label)} examSource={q.sourceLabel} compact /></div>
            </details>
          </article>
        ))}
      </div>

      {editing && <EditQuestionModal q={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setReloadKey((k) => k + 1); }} />}
    </div>
  );
}

// ---------------- Kasauti tests: set aside questions, full tests, sectional tests ----------------

export function KasautiTestsTab({ refreshTests }) {
  const toast = useToast();
  const [subjects, setSubjects] = useState(null);
  const [subject, setSubject] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    mcq('/admin/bank/subjects').then((d) => { setSubjects(d.subjects || []); setSubject((s) => s || d.subjects?.[0]?.subject || ''); }).catch((err) => toast.error(errorMessage(err)));
  }, [toast, reloadKey]);

  if (subjects === null) return <p className="text-sm text-text-tertiary">Loading…</p>;
  if (!subjects.length) return <p className="text-sm text-text-tertiary">Import a question bank first (“Word files” → “Question bank”).</p>;
  const s = subjects.find((x) => x.subject === subject) || subjects[0];
  const changed = () => { setReloadKey((k) => k + 1); refreshTests?.(); };

  if (!KASAUTI_FROM_BANK) {
    return (
      <div className="flex flex-col gap-5">
        <div className="bg-accent-soft-bg border border-accent-soft-border rounded-2xl p-4 text-sm text-text-secondary leading-relaxed">
          Every question in the question bank is in <b>{PRODUCTS.practice.name}</b>. {PRODUCTS.tests.name} gets its own questions: upload each paper as a Word file under
          “Word files” → <b>Full test</b>. Every test is saved <b>unpublished</b>: check it and publish it in “Create / Manage Tests”.
          {!KASAUTI_LIVE && <> {PRODUCTS.tests.name} is switched off for students for now, so they see “Coming soon”.</>}
        </div>
        <div className="bg-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
          <label className="max-w-sm"><span className={label}>Subject</span>
            <select className={input} value={s.subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((x) => <option key={x.subject}>{x.subject}</option>)}</select>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <Tile value={s.active ?? s.inAbhyas} text={`questions in ${PRODUCTS.practice.name}`} tone="good" />
            <Tile value={s.fullTests} text={`full tests (${s.fullTestsPublished} published)`} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-accent-soft-bg border border-accent-soft-border rounded-2xl p-4 text-sm text-text-secondary leading-relaxed">
        {PRODUCTS.tests.name} tests are built from the same question bank as {PRODUCTS.practice.name}, but from questions <b>set aside</b> for tests: those disappear from {PRODUCTS.practice.name}, so students meet them fresh in a test.
        Subtopics with 3 questions or fewer are shared by both. Every test is saved <b>unpublished</b>: check it and publish it in “Create / Manage Tests”.
      </div>
      <div className="bg-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
        <label className="max-w-sm"><span className={label}>Subject</span>
          <select className={input} value={s.subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((x) => <option key={x.subject}>{x.subject}</option>)}</select>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <Tile value={s.inAbhyas} text={`in ${PRODUCTS.practice.name}`} tone="good" />
          <Tile value={s.kasautiOnly} text={`${PRODUCTS.tests.name} only`} tone="brand" />
          <Tile value={s.shared} text="shared (small subtopics)" />
          <Tile value={s.unusedForTests} text="not used in a full test yet" />
          <Tile value={s.fullTests} text={`full tests (${s.fullTestsPublished} published)`} />
        </div>
      </div>
      <ReservePanel key={`reserve-${s.subject}`} current={s} onDone={changed} />
      <FullTestPanel key={`full-${s.subject}`} current={s} onDone={changed} />
      <SectionalPanel key={`sectional-${s.subject}`} subject={s.subject} reloadKey={reloadKey} onDone={changed} />
    </div>
  );
}

function ReservePanel({ current, onDone }) {
  const toast = useToast();
  const subject = current.subject;
  const [target, setTarget] = useState(String(Math.max(300, current.kasautiOnly)));
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const run = async (apply) => {
    setBusy(true);
    try {
      const r = await mcq('/admin/bank/kasauti-reserve', { method: 'POST', body: { subject, questions: Number(target) || 0, apply } });
      setPlan(r);
      if (apply) { toast.success(`${r.newlyReserved} questions set aside for ${PRODUCTS.tests.name}.`); setConfirm(false); onDone(); }
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const changes = plan && !plan.applied && plan.newlyReserved + plan.newlyShared > 0;
  return (
    <section className="bg-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
      <div>
        <p className="text-base font-extrabold text-text-primary">1. Set aside questions for {PRODUCTS.tests.name}</p>
        <p className="text-sm text-text-secondary mt-1 leading-relaxed">
          300 questions make three 100-question full tests. They are taken from every subtopic in proportion to its size, with the same mix of CSE and other exams, and only questions nobody has flagged.
          Every subtopic keeps at least 2 questions in {PRODUCTS.practice.name}. Running it again only adds more; to move a single question back, use the Question bank.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label><span className={label}>Questions for {PRODUCTS.tests.name} (total)</span><input type="number" min="0" step="100" className={`${input} w-44`} value={target} onChange={(e) => { setTarget(e.target.value); setPlan(null); }} /></label>
        <ActionButton tone="secondary" icon="eye" onClick={() => run(false)} disabled={busy}>{busy && !confirm ? 'Working…' : 'Preview'}</ActionButton>
        {changes && <ActionButton tone="primary" icon="check" onClick={() => setConfirm(true)} disabled={busy}>Apply</ActionButton>}
        {plan && !changes && !plan.applied && <span className="text-sm text-text-tertiary">Nothing to change: {plan.kasautiOnly} questions are already set aside.</span>}
      </div>
      {plan && <ReservePlan plan={plan} />}
      {confirm && plan && (
        <Modal title={`Set aside questions of ${subject}?`} onClose={() => setConfirm(false)}
          footer={<><ActionButton tone="secondary" onClick={() => setConfirm(false)}>Cancel</ActionButton><ActionButton tone="primary" icon="check" onClick={() => run(true)} disabled={busy}>{busy ? 'Applying…' : 'Yes, set them aside'}</ActionButton></>}>
          <div className="text-sm text-text-secondary flex flex-col gap-2 pb-2">
            <p><b className="text-text-primary">{plan.newlyReserved}</b> questions move to {PRODUCTS.tests.name} and disappear from {PRODUCTS.practice.name}{plan.newlyShared ? <>; <b className="text-text-primary">{plan.newlyShared}</b> questions of small subtopics become shared</> : null}.</p>
            <p>{PRODUCTS.practice.name} will show <b className="text-text-primary">{plan.inAbhyas}</b> questions of {subject}. Enough is set aside for <b className="text-text-primary">{plan.fullTestsPossible}</b> full test{plan.fullTestsPossible === 1 ? '' : 's'}.</p>
            <p className="text-text-tertiary">Do this before students start practising, so nobody has seen these questions already.</p>
          </div>
        </Modal>
      )}
    </section>
  );
}

function ReservePlan({ plan }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Tile value={plan.newlyReserved} text={plan.applied ? `moved to ${PRODUCTS.tests.name} now` : `will move to ${PRODUCTS.tests.name}`} tone="brand" />
        <Tile value={plan.kasautiOnly} text={`${PRODUCTS.tests.name} only, in total`} />
        <Tile value={plan.shared} text="shared (small subtopics)" />
        <Tile value={plan.inAbhyas} text={`left in ${PRODUCTS.practice.name}`} tone="good" />
      </div>
      {plan.shortBy > 0 && <p className="text-sm font-semibold text-status-warning-text">{plan.shortBy} short of {plan.target}: not enough unflagged questions while leaving 2 in every subtopic. Fix flagged questions in the Question bank and run it again.</p>}
      <p className="text-sm text-text-secondary">Enough for <b className="text-text-primary">{plan.fullTestsPossible}</b> more full test{plan.fullTestsPossible === 1 ? '' : 's'} of 100 questions.</p>
      <details className="rounded-xl border border-border-default">
        <summary className="px-4 py-2.5 text-sm font-bold text-brand cursor-pointer">Per topic</summary>
        <div className="overflow-x-auto px-4 pb-3">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-text-tertiary"><th className="py-1.5 pr-3">Topic</th><th className="pr-3 text-right">Questions</th><th className="pr-3 text-right">{PRODUCTS.tests.name}</th><th className="pr-3 text-right">Shared</th><th className="text-right">{PRODUCTS.practice.name}</th></tr></thead>
            <tbody>
              {plan.topics.map((t) => (
                <tr key={t.topic} className="border-t border-border-subtle">
                  <td className="py-1.5 pr-3 text-text-primary">{t.topic}</td>
                  <td className="pr-3 text-right tabular-nums">{t.questions}</td>
                  <td className="pr-3 text-right tabular-nums font-semibold text-brand">{t.kasauti}</td>
                  <td className="pr-3 text-right tabular-nums">{t.shared}</td>
                  <td className="text-right tabular-nums">{t.abhyas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function FullTestPanel({ current, onDone }) {
  const toast = useToast();
  const [cutoff, setCutoff] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null);
  const build = async () => {
    setBusy(true); setMade(null);
    try {
      const r = await mcq('/admin/tests/full', { method: 'POST', body: { subject: current.subject, expectedCutoff: cutoff === '' ? null : Number(cutoff) } });
      setMade(r);
      toast.success(`Created “${r.test.title}”.`);
      onDone();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <section className="bg-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
      <div>
        <p className="text-base font-extrabold text-text-primary">2. Build full tests</p>
        <p className="text-sm text-text-secondary mt-1 leading-relaxed">
          Each full test takes 100 set-aside questions that no other full test has used, spread over every topic. UPSC rules: 2 hours, +2 / −0.66. Deleting an unattempted full test gives its questions back.
        </p>
      </div>
      <p className="text-sm text-text-secondary">
        <b className="text-text-primary">{current.unusedForTests}</b> unused set-aside questions: enough for <b className="text-text-primary">{current.fullTestsPossible}</b> more full test{current.fullTestsPossible === 1 ? '' : 's'}.
        {current.fullTestsPossible < 1 && ' Set aside more questions above first.'}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label><span className={label}>Expected cut-off (optional)</span><input type="number" className={`${input} w-40`} value={cutoff} onChange={(e) => setCutoff(e.target.value)} placeholder="e.g. 90" /></label>
        <ActionButton tone="primary" icon="layers" onClick={build} disabled={busy || current.fullTestsPossible < 1}>{busy ? 'Building…' : `Build Full Test ${current.fullTests + 1}`}</ActionButton>
      </div>
      {made && <p className="text-sm text-status-success-text font-semibold">Created “{made.test.title}”: {made.test.questionCount} questions, {made.test.durationMinutes} min, unpublished. {made.moreFullTests} more full test{made.moreFullTests === 1 ? '' : 's'} possible.</p>}
    </section>
  );
}

function SectionalPanel({ subject, reloadKey, onDone }) {
  const toast = useToast();
  const [tree, setTree] = useState(undefined);
  const [picked, setPicked] = useState({}); // "topic" or "topic\u0000subtopic" -> true
  const [title, setTitle] = useState('');
  const [count, setCount] = useState('50');
  const [duration, setDuration] = useState('');
  const [cutoff, setCutoff] = useState('');
  const [onlyCse, setOnlyCse] = useState(false);
  const [skipReview, setSkipReview] = useState(true);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null);

  useEffect(() => {
    let cancelled = false;
    mcq(`/practice/subjects/${encodeURIComponent(subject)}/tree?pool=kasauti`).then((t) => { if (!cancelled) setTree(t); }).catch(() => { if (!cancelled) setTree(null); });
    return () => { cancelled = true; };
  }, [subject, reloadKey]);

  const toggle = (key) => setPicked((p) => { const n = { ...p }; if (n[key]) delete n[key]; else n[key] = true; return n; });
  const topics = Object.keys(picked).filter((k) => !k.includes('\u0000'));
  const subtopics = Object.keys(picked).filter((k) => k.includes('\u0000')).map((k) => { const [t, s] = k.split('\u0000'); return { topic: t, subtopic: s }; }).filter((s) => !picked[s.topic]);
  const poolSize = (tree?.topics || []).reduce((sum, t) => sum + (picked[t.topic] ? t.questions : t.subtopics.filter((s) => picked[`${t.topic}\u0000${s.subtopic}`]).reduce((a, s) => a + s.questions, 0)), 0);
  const nothingPicked = !topics.length && !subtopics.length;

  const build = async () => {
    setBusy(true); setMade(null);
    try {
      const r = await mcq('/admin/tests/sectional', { method: 'POST', body: { subject, title, count: Number(count), topics, subtopics, onlyCse, skipReview, durationMinutes: duration ? Number(duration) : undefined, expectedCutoff: cutoff === '' ? null : Number(cutoff) } });
      setMade(r.test);
      toast.success('Sectional test created.');
      onDone();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <section className="bg-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
      <div>
        <p className="text-base font-extrabold text-text-primary">3. Build a sectional test (optional)</p>
        <p className="text-sm text-text-secondary mt-1 leading-relaxed">
          A shorter test on chosen topics, from the set-aside questions (it may repeat questions of the full tests, never {PRODUCTS.practice.name}-only ones). About 1.2 minutes a question unless you set a duration.
        </p>
      </div>
      {tree === undefined ? <p className="text-sm text-text-tertiary">Loading…</p> : !tree ? (
        <p className="text-sm text-text-tertiary">No questions of {subject} are set aside yet. Do step 1 first.</p>
      ) : (
        <>
          <div className="grid md:grid-cols-3 gap-3">
            <label className="md:col-span-3"><span className={label}>Test title</span><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Sectional: Climatology" /></label>
            <label><span className={label}>Questions</span><input type="number" min="5" max="200" className={input} value={count} onChange={(e) => setCount(e.target.value)} /></label>
            <label><span className={label}>Duration (minutes, empty = automatic)</span><input type="number" min="5" className={input} value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
            <label><span className={label}>Expected cut-off (optional)</span><input type="number" className={input} value={cutoff} onChange={(e) => setCutoff(e.target.value)} /></label>
            <div className="md:col-span-3 flex flex-wrap gap-4 text-sm font-semibold text-text-secondary">
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" className="accent-brand" checked={onlyCse} onChange={(e) => setOnlyCse(e.target.checked)} /> Only UPSC CSE questions</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" className="accent-brand" checked={skipReview} onChange={(e) => setSkipReview(e.target.checked)} /> Leave out questions still marked “needs checking”</label>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-extrabold text-text-primary">Choose topics or subtopics</p>
              <span className="text-xs text-text-tertiary">{nothingPicked ? 'Nothing picked = whole subject' : `${poolSize} questions to pick from`}</span>
            </div>
            <div className="flex flex-col gap-2 max-h-[28rem] overflow-y-auto">
              {tree.topics.map((t) => (
                <details key={t.topic} className="rounded-lg border border-border-subtle">
                  <summary className="flex items-center gap-2 px-3 py-2 cursor-pointer text-sm">
                    <input type="checkbox" className="accent-brand" checked={!!picked[t.topic]} onChange={() => toggle(t.topic)} onClick={(e) => e.stopPropagation()} />
                    <span className="font-semibold text-text-primary">{t.topic}</span><span className="text-text-tertiary">({t.questions})</span>
                  </summary>
                  <div className="px-9 pb-2 flex flex-col gap-1">
                    {t.subtopics.map((s) => {
                      const key = `${t.topic}\u0000${s.subtopic}`;
                      return (
                        <label key={key} className="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
                          <input type="checkbox" className="accent-brand" disabled={!!picked[t.topic]} checked={!!picked[t.topic] || !!picked[key]} onChange={() => toggle(key)} />
                          {s.subtopic} <span className="text-text-tertiary">({s.questions})</span>
                        </label>
                      );
                    })}
                  </div>
                </details>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton tone="primary" icon="layers" onClick={build} disabled={busy || !title.trim()}>{busy ? 'Building…' : 'Build sectional test'}</ActionButton>
            {made && <span className="text-sm text-status-success-text font-semibold">Created “{made.title}”: {made.questionCount} questions, {made.durationMinutes} min, unpublished.</span>}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------- pricing: Abhyas and Kasauti are sold separately ----------------

const SAMPLE_SIZES = [0, 5, 6, 7, 8, 9, 10];

// One product's price for one subject. product 'practice' = Abhyas (also sets the free sample), 'tests' = Kasauti.
function PriceBlock({ subject, product, initial, configured, live, note, onSaved }) {
  const toast = useToast();
  const P = PRODUCTS[product];
  const [d, setD] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setSaving(true);
    try {
      await mcq(`/admin/subject-pricing/${encodeURIComponent(subject)}`, {
        method: 'PUT',
        body: {
          product,
          price: Number(d.price),
          discountedPrice: Number(d.discountedPrice) || 0,
          useDiscount: d.useDiscount,
          isFree: d.isFree,
          ...(product === 'practice' ? { previewCount: Number(d.previewCount) || 0 } : {})
        }
      });
      toast.success(`${P.name} price saved for ${subject}.`);
      onSaved();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  const small = 'w-24 bg-page border border-border-default rounded-lg px-2 py-1.5 text-sm';
  return (
    <div className="rounded-xl px-3 py-2.5 bg-sunken flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-text-primary"><Icon name={P.icon} className="w-4 h-4 text-brand" />{P.name}</p>
        {note && <span className="text-xs text-text-tertiary">{note}</span>}
        {!configured && <Chip tone="warning">not on sale yet: save a price</Chip>}
        {!live && <Chip>switched off for students</Chip>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary">Price ₹<input type="number" min="0" className={small} value={d.price} onChange={(e) => set('price', e.target.value)} disabled={d.isFree} /></label>
        <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary cursor-pointer"><input type="checkbox" className="accent-brand" checked={d.useDiscount} onChange={(e) => set('useDiscount', e.target.checked)} disabled={d.isFree} /> Discount</label>
        {d.useDiscount && !d.isFree && <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary">₹<input type="number" min="0" className={small} value={d.discountedPrice} onChange={(e) => set('discountedPrice', e.target.value)} /></label>}
        <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary cursor-pointer"><input type="checkbox" className="accent-brand" checked={d.isFree} onChange={(e) => set('isFree', e.target.checked)} /> Free for everyone</label>
        {product === 'practice' && !d.isFree && (
          <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary" title="Students who have not bought it can try this many questions in every subtopic">
            Free sample per subtopic
            <select className="bg-page border border-border-default rounded-lg px-2 py-1.5 text-sm" value={d.previewCount} onChange={(e) => set('previewCount', e.target.value)}>
              {SAMPLE_SIZES.map((n) => <option key={n} value={String(n)}>{n === 0 ? 'None' : `${n} questions`}</option>)}
              {!SAMPLE_SIZES.includes(Number(d.previewCount)) && <option value={d.previewCount}>{d.previewCount} questions</option>}
            </select>
          </label>
        )}
        <ActionButton size="sm" tone="primary" onClick={save} disabled={saving} className="ml-auto">{saving ? 'Saving…' : `Save ${P.name} price`}</ActionButton>
      </div>
    </div>
  );
}

function PriceRow({ s, onSaved }) {
  const abhyasLive = useAbhyasLive();
  const a = s.abhyas || {};
  return (
    <div className="bg-surface border border-border-default rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-extrabold text-text-primary mr-1">{s.subject}</p>
        <Chip tone={s.hasBank ? 'brand' : 'neutral'}>{s.hasBank ? 'question bank ready' : 'no question bank yet'}</Chip>
        {KASAUTI_IN_ADMIN && <Chip tone={s.hasTests ? 'brand' : 'neutral'}>{s.hasTests ? 'has tests' : 'no tests yet'}</Chip>}
      </div>
      <PriceBlock
        subject={s.subject} product="practice" live={abhyasLive} configured={!!a.configured} onSaved={onSaved}
        note={PRODUCTS.practice.tagline.toLowerCase()}
        initial={{ price: String(a.price ?? 500), discountedPrice: String(a.discountedPrice || ''), useDiscount: !!a.useDiscount, isFree: !!a.isFree, previewCount: String(a.configured ? (s.previewCount ?? 5) : 5) }}
      />
      {/* Kasauti's price: hidden while Kasauti is hidden in the admin panel (KASAUTI_IN_ADMIN, lib/features.js) */}
      {KASAUTI_IN_ADMIN && <PriceBlock
        subject={s.subject} product="tests" live={KASAUTI_LIVE} configured={!!s.configured && s.hasTests} onSaved={onSaved}
        note={PRODUCTS.tests.tagline.toLowerCase()}
        initial={{ price: String(s.price), discountedPrice: String(s.discountedPrice || ''), useDiscount: !!s.useDiscount, isFree: !!s.isFree }}
      />}
    </div>
  );
}

export function ProductPricingTab() {
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => { mcq('/admin/subject-pricing').then((d) => setSubjects(d.subjects || [])).catch((err) => setError(errorMessage(err))); }, [reloadKey]);
  return (
    <div className="flex flex-col gap-4">
      {!KASAUTI_IN_ADMIN ? (
        <div className="bg-accent-soft-bg border border-accent-soft-border rounded-2xl p-4 text-sm text-text-secondary leading-relaxed">
          Each subject has its own <b>{PRODUCTS.practice.name}</b> price. A student who buys {PRODUCTS.practice.name} for a subject gets every question of its bank, with unlimited practice.
          The free sample lets anyone try the first few questions of every subtopic before buying.
        </div>
      ) : (
      <div className="bg-accent-soft-bg border border-accent-soft-border rounded-2xl p-4 text-sm text-text-secondary leading-relaxed">
        <b>{PRODUCTS.practice.name}</b> and <b>{PRODUCTS.tests.name}</b> are sold separately: each subject has its own price for each.
        A student who buys {PRODUCTS.practice.name} for a subject gets every question of its bank; {PRODUCTS.tests.name} unlocks every test of the subject, including tests added later.
        The free sample lets anyone try the first few questions of every {PRODUCTS.practice.name} subtopic before buying.
        Students who bought the old MCQ test series keep {PRODUCTS.tests.name} for the subjects they bought; they do not get {PRODUCTS.practice.name}.
        Tests marked free in “Create / Manage Tests” stay free whatever the price.
      </div>
      )}
      {error && <p className="text-sm text-status-danger-text font-semibold">{error}</p>}
      {subjects === null && !error && <p className="text-sm text-text-tertiary">Loading…</p>}
      {subjects?.length === 0 && <p className="text-sm text-text-tertiary">No subjects with tests or a question bank yet.</p>}
      {subjects?.map((s) => <PriceRow key={`${s.subject}-${reloadKey}`} s={s} onSaved={() => setReloadKey((k) => k + 1)} />)}
    </div>
  );
}

// ---------------- "Make it live for everybody": opens Abhyas to every student ----------------

// The admin types a phrase to confirm, and the server checks the same phrase (controllers/mcqLiveController.js).
export function AbhyasLiveSwitch() {
  const toast = useToast();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(null); // 'on' | 'off' while the confirm box is open
  const [typed, setTyped] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // A server from before this switch answers with something else: say so instead of breaking the page
    mcq('/admin/abhyas-live')
      .then((d) => (d && typeof d.live === 'boolean' && d.confirm ? setStatus(d) : setError('the server is still being updated. Refresh this page in a few minutes.')))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <p className="mb-6 text-sm text-status-danger-text font-semibold">Could not load the Abhyas switch: {error}</p>;
  if (!status) return null;

  const turningOn = asking === 'on';
  const phrase = turningOn ? status.confirm.on : status.confirm.off;
  const matches = typed.trim().toUpperCase() === phrase;
  const unpriced = status.unpriced || [];
  const open = (which) => { setTyped(''); setAsking(which); };
  const close = () => { if (!saving) setAsking(null); };
  const save = async () => {
    if (!matches) return;
    setSaving(true);
    try {
      const next = await mcq('/admin/abhyas-live', { method: 'POST', body: { live: turningOn, confirm: typed } });
      setStatus(next);
      setAbhyasLive(next.live);
      setAsking(null);
      toast.success(next.live ? `${PRODUCTS.practice.name} is now live for everybody.` : `${PRODUCTS.practice.name} is hidden from students again.`);
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };

  return (
    <>
      <section className={`mb-6 rounded-2xl border p-4 md:p-5 flex flex-wrap items-center gap-4 ${status.live ? 'bg-status-success-bg border-status-success-text/30' : 'bg-surface border-border-default'}`}>
        <div className="flex-1 min-w-[260px]">
          <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-text-primary">
            <Icon name={PRODUCTS.practice.icon} className="w-4 h-4 text-brand" />
            {status.live ? `${PRODUCTS.practice.name} is live for everybody` : `${PRODUCTS.practice.name} is open to admins only`}
            <Chip tone={status.live ? 'success' : 'neutral'}>{status.live ? 'Live' : 'Admins only'}</Chip>
          </p>
          <p className="text-sm text-text-secondary mt-1 leading-relaxed">
            {status.live
              ? (status.forcedByEnv
                ? 'Switched on by ABHYAS_LIVE=true in the server settings on Render.'
                : `Since ${formatDate(status.changedAt)}${status.changedBy ? `, by ${status.changedBy}` : ''}.`)
              : `Students see ${PRODUCTS.practice.name} marked “Soon” in their menu and cannot open or buy it. ${status.subjects} subjects and ${status.questions.toLocaleString('en-IN')} questions are ready.`}
          </p>
          {!status.live && unpriced.length > 0 && (
            <p className="text-xs text-status-warning-text font-semibold mt-1.5">
              {unpriced.length} of {status.subjects} subjects have no {PRODUCTS.practice.name} price yet, so students will not see them on Buy &amp; Plans. Save prices in the Pricing tab first.
            </p>
          )}
        </div>
        {status.live
          ? !status.forcedByEnv && <ActionButton size="sm" tone="ghost" onClick={() => open('off')}>Hide it from students again</ActionButton>
          : <ActionButton tone="primary" icon="zap" onClick={() => open('on')}>Make it live for everybody</ActionButton>}
      </section>

      {asking && (
        <Modal
          title={turningOn ? `Make ${PRODUCTS.practice.name} live for everybody?` : `Hide ${PRODUCTS.practice.name} from students?`}
          onClose={close}
          footer={(
            <>
              <ActionButton tone="secondary" onClick={close} disabled={saving}>Cancel</ActionButton>
              <ActionButton tone={turningOn ? 'primary' : 'danger'} onClick={save} disabled={!matches || saving}>
                {saving ? 'Saving…' : turningOn ? 'Make it live' : 'Hide it'}
              </ActionButton>
            </>
          )}
        >
          <div className="flex flex-col gap-3 text-sm text-text-secondary leading-relaxed">
            {turningOn ? (
              <ul className="list-disc pl-5 flex flex-col gap-1">
                <li>Every student can open {PRODUCTS.practice.name} from their menu and their Today page (the “Soon” mark goes away).</li>
                <li>They can practise the free sample questions you set, and buy subjects on Buy &amp; Plans.</li>
                <li>{status.subjects} subjects and {status.questions.toLocaleString('en-IN')} questions are in the bank.</li>
                {unpriced.length > 0 && (
                  <li className="text-status-warning-text font-semibold">
                    No price yet for {unpriced.length} subject{unpriced.length === 1 ? '' : 's'}: {unpriced.slice(0, 6).join(', ')}{unpriced.length > 6 ? ` and ${unpriced.length - 6} more` : ''}. Students will not see {unpriced.length === 1 ? 'it' : 'them'} on Buy &amp; Plans.
                  </li>
                )}
              </ul>
            ) : (
              <p>Students lose access straight away, including subjects they have bought, until you make it live again. Their progress is kept.</p>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-text-secondary">Type <b className="text-text-primary font-mono">{phrase}</b> to confirm</span>
              <input
                autoFocus
                className={input}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          </div>
        </Modal>
      )}
    </>
  );
}
