import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import TopicBody from '../components/economy/TopicBody';
import { blocksToText, textToBlocks } from '../lib/economyMarkup';
import {
  adminStatus, adminListTopics, adminUpdateTopic, adminAiExtras, adminUpdateTheme,
  adminThemeAiExtras, adminStopThemeAiExtras, adminAiExtrasJobs, adminPublishThemeExtras, adminImport, adminUploadSourcePdf, SOURCE_LABEL,
  adminListPyqs, adminPlacePyq, adminStartPyqTagging, adminStopPyqTagging, adminPyqTagging,
  adminGetVisibility, adminSetVisibility,
  adminCreateMasterSubject, adminCreateMasterBrand, adminUploadDocxBundle, adminGetUploadDocxStatus, adminStopUploadDocx,
  listMasterSubjects, setMasterSubject, getMasterSubject,
} from '../lib/economyApi';

// ---------------------------------------------------------------------------
// Admin → Master File Data. Load the parsed Master File, publish themes, link them to Question
// Bank PYQs, fix anything the parser got wrong, and add the "Conceptual depth", "Additional facts"
// and "Peripheral knowledge" boxes (hand-written or AI-drafted, then published per topic).
// PYQs tab: place Economy Question Bank PYQs under topics (AI first, then review by hand).
// Since the Master File hub this is "Master File Data": the subject switch on top picks which
// subject's Master File is being edited (the PYQs tab is Economy-only).
// ---------------------------------------------------------------------------

const card = 'bg-surface border border-border-default rounded-2xl p-5';
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-brand text-text-on-accent hover:bg-brand-hover`;
const btnGhost = `${btn} border border-border-default text-text-secondary hover:text-text-primary hover:border-brand`;
const input = 'w-full bg-surface border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-brand';

const ADMIN_SUBJECT_KEY = 'admin_master_subject';
const ADMIN_BRAND_KEY = 'admin_master_brand';

const SUBJECT_COLORS = ['teal', 'emerald', 'sky', 'amber', 'rose', 'violet'];
const brandsOf = (s) => (Array.isArray(s?.brands) && s.brands.length ? s.brands : [{
  key: 'default', title: s.title, blurb: s.blurb || '', color: s.color || '', isDefault: true,
  themeCount: s.themeCount, publishedCount: s.publishedCount, topicCount: s.topicCount, done: s.done, due: s.due,
}]);

export default function AdminEconomyMaster() {
  const [subjects, setSubjects] = useState(null);
  const [current, setCurrent] = useState(null);
  const [currentBrand, setCurrentBrand] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [newSub, setNewSub] = useState({ title: '', blurb: '', color: 'teal' });
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState('');
  const [addingBrand, setAddingBrand] = useState(false);
  const [newBrand, setNewBrand] = useState({ title: '', blurb: '', color: 'amber' });
  const [creatingBrand, setCreatingBrand] = useState(false);
  const [brandErr, setBrandErr] = useState('');

  const loadSubjects = useCallback((preferSubjectKey, preferBrandKey) => (
    listMasterSubjects()
      .then((d) => {
        setSubjects(d.subjects);
        const savedS = preferSubjectKey || (() => { try { return sessionStorage.getItem(ADMIN_SUBJECT_KEY); } catch { return null; } })();
        const pickS = d.subjects.find((x) => x.key === savedS) || d.subjects[0];
        if (pickS) {
          const bList = brandsOf(pickS);
          const savedB = preferBrandKey || (() => { try { return sessionStorage.getItem(ADMIN_BRAND_KEY); } catch { return null; } })();
          const pickB = bList.find((b) => b.key === savedB) || bList[0];
          setMasterSubject(pickS, pickB);
          setCurrent(pickS);
          setCurrentBrand(pickB);
        }
      })
      .catch((e) => setError(e.message))
  ), []);

  useEffect(() => { loadSubjects(); }, [loadSubjects]);

  const choose = (subj) => {
    const pickB = brandsOf(subj)[0];
    setMasterSubject(subj, pickB);
    try {
      sessionStorage.setItem(ADMIN_SUBJECT_KEY, subj.key);
      sessionStorage.setItem(ADMIN_BRAND_KEY, pickB.key);
    } catch { /* private mode */ }
    setAddingBrand(false);
    setBrandErr('');
    setCurrent(subj);
    setCurrentBrand(pickB);
  };

  const chooseBrand = (brand) => {
    setMasterSubject(current, brand);
    try { sessionStorage.setItem(ADMIN_BRAND_KEY, brand.key); } catch { /* private mode */ }
    setCurrentBrand(brand);
  };

  const createSubject = async (e) => {
    e.preventDefault();
    if (!newSub.title.trim()) return;
    setCreating(true);
    setCreateErr('');
    try {
      const { subject } = await adminCreateMasterSubject(newSub);
      setNewSub({ title: '', blurb: '', color: 'teal' });
      setAdding(false);
      await loadSubjects(subject.key, 'default');
    } catch (err) {
      setCreateErr(err.message);
    } finally {
      setCreating(false);
    }
  };

  const createBrand = async (e) => {
    e.preventDefault();
    if (!newBrand.title.trim() || !current) return;
    setCreatingBrand(true);
    setBrandErr('');
    try {
      const { brand } = await adminCreateMasterBrand(current.key, newBrand);
      setNewBrand({ title: '', blurb: '', color: 'amber' });
      setAddingBrand(false);
      try { sessionStorage.setItem(ADMIN_BRAND_KEY, brand.key); } catch { /* private mode */ }
      await loadSubjects(current.key, brand.key);
    } catch (err) {
      setBrandErr(err.message);
    } finally {
      setCreatingBrand(false);
    }
  };

  const currentKey = current?.key;
  const currentBrandKey = currentBrand?.key;
  const handleChanged = useCallback(() => {
    if (currentKey) loadSubjects(currentKey, currentBrandKey);
  }, [loadSubjects, currentKey, currentBrandKey]);

  if (error) return <div className="max-w-6xl mx-auto p-6 text-sm text-status-danger-text">{error}</div>;
  if (!subjects || !current || !currentBrand) return <div className="py-24 flex justify-center"><LoadingSpinner /></div>;
  const brandList = brandsOf(current);
  return (
    <>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 -mb-2 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-tertiary mr-1">Subject</span>
          {subjects.map((x) => (
            <button
              key={x.key}
              onClick={() => choose(x)}
              aria-pressed={current.key === x.key}
              className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border cursor-pointer ${current.key === x.key ? 'bg-brand text-text-on-accent border-brand' : 'bg-surface text-text-secondary border-border-default hover:border-brand/50'}`}
            >
              {x.title} <span className="opacity-70 tabular-nums">· {x.topicCount}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setAdding((v) => !v); setCreateErr(''); }}
            className="h-9 px-3.5 rounded-full text-[13px] font-semibold border border-dashed border-brand/60 text-brand hover:bg-accent-soft-bg cursor-pointer"
          >
            {adding ? 'Cancel' : '+ New subject'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-tertiary mr-1">Master File</span>
          {brandList.map((b) => (
            <button
              key={b.key}
              onClick={() => chooseBrand(b)}
              aria-pressed={currentBrand.key === b.key}
              className={`h-8 px-3 rounded-full text-[12.5px] font-semibold border cursor-pointer ${currentBrand.key === b.key ? 'bg-ink-900 text-paper-0 border-ink-900 dark:bg-teal-500/25 dark:text-teal-100 dark:border-teal-400/50' : 'bg-surface text-text-secondary border-border-default hover:border-brand/50'}`}
            >
              {b.isDefault ? `Default (${current.title})` : b.title} <span className="opacity-70 tabular-nums">· {b.topicCount}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setAddingBrand((v) => !v); setBrandErr(''); }}
            className="h-8 px-3 rounded-full text-[12.5px] font-semibold border border-dashed border-brand/60 text-brand hover:bg-accent-soft-bg cursor-pointer"
          >
            {addingBrand ? 'Cancel' : `+ Add brand inside ${current.title}`}
          </button>
        </div>

        {adding && (
          <form onSubmit={createSubject} className={`${card} grid sm:grid-cols-12 gap-3 items-end`}>
            <label className="sm:col-span-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Subject name</span>
              <input
                className={input}
                placeholder="e.g. Modern History"
                value={newSub.title}
                onChange={(e) => setNewSub((s) => ({ ...s, title: e.target.value }))}
                required
              />
            </label>
            <label className="sm:col-span-5 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Short description (optional)</span>
              <input
                className={input}
                placeholder="Theme-wise test notes, peripheral box & PYQs"
                value={newSub.blurb}
                onChange={(e) => setNewSub((s) => ({ ...s, blurb: e.target.value }))}
              />
            </label>
            <label className="sm:col-span-1 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Tint</span>
              <select
                className={input}
                value={newSub.color}
                onChange={(e) => setNewSub((s) => ({ ...s, color: e.target.value }))}
              >
                {SUBJECT_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <div className="sm:col-span-2">
              <button type="submit" disabled={creating || !newSub.title.trim()} className={`${btnPrimary} w-full h-[38px]`}>
                {creating ? 'Creating…' : 'Create subject'}
              </button>
            </div>
            {createErr && <p className="sm:col-span-12 text-xs text-status-danger-text">{createErr}</p>}
          </form>
        )}

        {addingBrand && (
          <form onSubmit={createBrand} className={`${card} grid sm:grid-cols-12 gap-3 items-end`}>
            <label className="sm:col-span-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Brand / Master File name</span>
              <input
                className={input}
                placeholder={`e.g. Vajiram ${current.title} Master File`}
                value={newBrand.title}
                onChange={(e) => setNewBrand((s) => ({ ...s, title: e.target.value }))}
                required
              />
            </label>
            <label className="sm:col-span-5 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Short description (optional)</span>
              <input
                className={input}
                placeholder="e.g. Vajiram & Ravi test series notes with diagrams and PYQs"
                value={newBrand.blurb}
                onChange={(e) => setNewBrand((s) => ({ ...s, blurb: e.target.value }))}
              />
            </label>
            <label className="sm:col-span-1 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Tint</span>
              <select
                className={input}
                value={newBrand.color}
                onChange={(e) => setNewBrand((s) => ({ ...s, color: e.target.value }))}
              >
                {SUBJECT_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <div className="sm:col-span-2">
              <button type="submit" disabled={creatingBrand || !newBrand.title.trim()} className={`${btnPrimary} w-full h-[38px]`}>
                {creatingBrand ? 'Adding…' : 'Add Master File'}
              </button>
            </div>
            {brandErr && <p className="sm:col-span-12 text-xs text-status-danger-text">{brandErr}</p>}
          </form>
        )}
      </div>
      <AdminSubject key={`${current.key}::${currentBrand.key}`} onSubjectsChanged={handleChanged} />
    </>
  );
}

function AdminSubject({ onSubjectsChanged }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(null); // themes | show | topics | pyqs | setup

  const reload = useCallback(() => adminStatus().then((d) => {
    setStatus(d);
    const total = d.themes.reduce((n, t) => n + t.topicCount, 0);
    setTab((prev) => prev || (total === 0 ? 'setup' : 'themes'));
  }).catch((e) => setError(e.message)), []);
  useEffect(() => { reload(); }, [reload]);

  const refreshAll = useCallback(() => { reload(); onSubjectsChanged?.(); }, [reload, onSubjectsChanged]);

  if (error) return <div className="max-w-6xl mx-auto p-6 text-sm text-status-danger-text">{error}</div>;
  if (!status || !tab) return <div className="py-24 flex justify-center"><LoadingSpinner /></div>;

  const totalTopics = status.themes.reduce((n, t) => n + t.topicCount, 0);
  const heading = (getMasterSubject().brand || 'default') !== 'default'
    ? getMasterSubject().brandTitle
    : `${getMasterSubject().title} Master File`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-primary">{heading}</h1>
          <p className="text-sm text-text-secondary">{totalTopics} topics · {status.themes.filter((t) => t.isPublished).length}/{status.themes.length} themes published</p>
        </div>
        <div className="flex flex-wrap gap-1 bg-sunken rounded-xl p-1">
          {[['setup', 'Upload & Import'], ['themes', 'Themes'], ['show', 'Show / hide'], ['topics', 'Topics'], ...(status.subject?.hasPyqBank !== false ? [['pyqs', 'PYQs']] : [])].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tab === k ? 'bg-surface text-text-primary shadow-sm' : 'text-text-tertiary'}`}>{l}</button>
          ))}
        </div>
      </header>

      {totalTopics === 0 && tab !== 'setup' && (
        <p className="text-sm bg-status-warning-bg text-status-warning-text rounded-xl px-4 py-3">
          No topics yet. Go to <button className="underline font-bold cursor-pointer" onClick={() => setTab('setup')}>Upload &amp; Import</button> to upload Word files and build this Master File.
        </p>
      )}

      {tab === 'setup' && <SetupPanel status={status} onChanged={refreshAll} />}
      {tab === 'show' && <VisibilityPanel />}
      {tab === 'themes' && <ThemesPanel status={status} onChanged={refreshAll} />}
      {tab === 'topics' && <TopicsPanel themes={status.themes} ai={status.ai} />}
      {tab === 'pyqs' && <PyqsPanel themes={status.themes} />}
    </div>
  );
}

// ============================================================================ show / hide

// One switch per part of the topic page, for this subject only. Saves on tap; nothing is deleted.
function VisibilityPanel() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { adminGetVisibility().then(setData).catch((e) => setErr(e.message)); }, []);

  const toggle = async (part) => {
    setBusy(part.key);
    setErr('');
    try { setData(await adminSetVisibility({ [part.key]: !part.on })); } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };

  if (!data) return err ? <p className="text-sm text-status-danger-text">{err}</p> : <div className="py-12 flex justify-center"><LoadingSpinner /></div>;
  const gone = data.total - data.visible;
  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="font-semibold text-text-primary">What {getMasterSubject().brandTitle || getMasterSubject().title} shows</h2>
        <p className="text-sm text-text-secondary mt-1">Switch a part off to remove it from every {getMasterSubject().brandTitle || getMasterSubject().title} topic. Nothing is deleted, so you can switch it back on any time.</p>
      </div>
      <p role="status" className={`text-sm rounded-xl px-4 py-3 ${gone ? 'bg-status-warning-bg text-status-warning-text' : 'bg-sunken text-text-secondary'}`}>
        Topics with something to show: <b className="tabular-nums">{data.visible}</b> of <b className="tabular-nums">{data.total}</b>.
        {gone > 0 && ` The other ${gone} have nothing left and are hidden.`} Students see them once their theme is published.
      </p>
      {err && <p className="text-sm text-status-danger-text">{err}</p>}
      <ul className="divide-y divide-border-default">
        {data.parts.map((p) => (
          <li key={p.key} className="flex items-center justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-text-primary">{p.label} <span className="ml-1 text-xs font-medium text-text-tertiary tabular-nums">{p.topics ? `on ${p.topics} topics` : 'none yet'}</span></p>
              <p className="text-[13px] text-text-secondary mt-0.5">{p.hint}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={p.on}
              aria-label={p.label}
              disabled={!!busy}
              onClick={() => toggle(p)}
              className={`relative h-8 w-14 flex-shrink-0 rounded-full cursor-pointer transition-colors disabled:opacity-60 ${p.on ? 'bg-brand' : 'bg-border-default'}`}
            >
              <span className={`absolute left-1 top-1 size-6 rounded-full bg-white shadow transition-transform ${p.on ? 'translate-x-6' : ''}`} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ============================================================================ setup

const DOCX_SLOTS = [
  { key: 'notes', label: '1 · Theme-wise Notes (.docx)', hint: 'e.g. Master File Theme-wise Tests …docx (themes, topics, tables, boxes & diagrams)' },
  { key: 'peripheral', label: '2 · Peripheral Knowledge Box (.docx)', hint: 'Optional — e.g. Geography Peripheral Knowledge Box Complete.docx (maps & facts)' },
  { key: 'pyqsArranged', label: '3 · PYQs arranged by topics (.docx)', hint: 'Optional — e.g. Geography PYQs arranged by Master File topics.docx' },
  { key: 'pyqsCompilation', label: '4 · Complete PYQ Compilation (.docx)', hint: 'Optional — e.g. Geography_PYQs_2010-2026.docx (dedupes & fills missing PYQs/tags)' },
];

function SetupPanel({ status, onChanged }) {
  const [docxFiles, setDocxFiles] = useState({ notes: null, peripheral: null, pyqsArranged: null, pyqsCompilation: null });
  const [opts, setOpts] = useState({
    mode: 'merge',
    overwriteEdited: false,
    overwriteExtras: false,
    autoPublishThemes: false,
    useGeminiPyqs: !!status.geminiReady,
    useGeminiFallback: !!status.geminiReady,
    useGeminiExtras: false,
  });
  const [job, setJob] = useState(status.uploadJob || null);
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('merge');
  const [overwriteEdited, setOverwriteEdited] = useState(false);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const onChangedRef = useRef(onChanged);
  useEffect(() => { onChangedRef.current = onChanged; }, [onChanged]);
  const wasRunningRef = useRef(false);
  const pollJob = useCallback(() => adminGetUploadDocxStatus().then((d) => setJob(d.job)).catch(() => {}), []);
  useEffect(() => {
    if (!job?.running) {
      if (wasRunningRef.current) {
        wasRunningRef.current = false;
        onChangedRef.current?.();
      }
      return undefined;
    }
    wasRunningRef.current = true;
    const id = setInterval(() => { pollJob(); }, 2000);
    return () => { clearInterval(id); };
  }, [job?.running, pollJob]);

  const hasAnyDocx = Object.values(docxFiles).some(Boolean);
  const startUpload = async () => {
    if (!hasAnyDocx) return;
    setBusy('docx');
    setErr('');
    try {
      const d = await adminUploadDocxBundle({ files: docxFiles, options: opts });
      setJob(d.job);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy('');
    }
  };
  const stopUpload = async () => {
    try { await adminStopUploadDocx(); pollJob(); } catch (e) { setErr(e.message); }
  };

  const run = async (dryRun) => {
    if (!file) return;
    setBusy(dryRun ? 'check' : 'import');
    setErr('');
    try {
      const r = await adminImport(file, { mode, dryRun, overwriteEdited });
      setReport(r);
      if (!dryRun) onChanged();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy('');
    }
  };

  const uploadPdf = async (f) => {
    if (!f) return;
    setBusy('pdf');
    setErr('');
    try {
      await adminUploadSourcePdf(f);
      onChanged();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-text-primary text-base">Upload Word (.docx) files to build {getMasterSubject().brandTitle || getMasterSubject().title}</h2>
            <p className="text-xs text-text-secondary mt-1">
              Upload one or all four Master File Word docs directly. Diagrams &amp; maps are extracted and uploaded to storage automatically.
            </p>
          </div>
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${status.geminiReady ? 'bg-status-success-bg text-status-success-text' : 'bg-status-warning-bg text-status-warning-text'}`}>
            {status.geminiReady ? 'Gemini API ready' : 'GEMINI_API_KEY missing'}
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          {DOCX_SLOTS.map((slot) => (
            <label key={slot.key} className="block rounded-xl border border-border-default bg-page/60 p-3 space-y-1.5 cursor-pointer hover:border-brand/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-text-primary">{slot.label}</span>
                {docxFiles[slot.key] && (
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); setDocxFiles((f) => ({ ...f, [slot.key]: null })); }}
                    className="text-[11px] text-status-danger-text hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-text-tertiary">{slot.hint}</p>
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disabled={!!job?.running || !!busy}
                onChange={(e) => setDocxFiles((f) => ({ ...f, [slot.key]: e.target.files?.[0] || null }))}
                className="text-xs block w-full pt-1"
              />
              {docxFiles[slot.key] && (
                <p className="text-[11px] font-semibold text-brand truncate">{docxFiles[slot.key].name}</p>
              )}
            </label>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-secondary bg-sunken/70 rounded-xl p-3">
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={opts.mode === 'merge'} onChange={() => setOpts((o) => ({ ...o, mode: 'merge' }))} />
            Merge (keep existing)
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={opts.mode === 'replace'} onChange={() => setOpts((o) => ({ ...o, mode: 'replace' }))} />
            Replace (hide missing topics)
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={opts.autoPublishThemes} onChange={(e) => setOpts((o) => ({ ...o, autoPublishThemes: e.target.checked }))} />
            Publish themes automatically
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={opts.overwriteEdited} onChange={(e) => setOpts((o) => ({ ...o, overwriteEdited: e.target.checked }))} />
            Overwrite hand-edited topics
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={opts.overwriteExtras} onChange={(e) => setOpts((o) => ({ ...o, overwriteExtras: e.target.checked }))} />
            Overwrite existing peripheral box
          </label>
          <span className="basis-full h-0" />
          <label className="flex items-center gap-1.5 font-medium text-text-primary">
            <input type="checkbox" disabled={!status.geminiReady} checked={opts.useGeminiPyqs} onChange={(e) => setOpts((o) => ({ ...o, useGeminiPyqs: e.target.checked }))} />
            Place unplaced PYQs with Gemini
          </label>
          <label className="flex items-center gap-1.5 font-medium text-text-primary">
            <input type="checkbox" disabled={!status.geminiReady} checked={opts.useGeminiFallback} onChange={(e) => setOpts((o) => ({ ...o, useGeminiFallback: e.target.checked }))} />
            Gemini fallback parser if layout differs
          </label>
          <label className="flex items-center gap-1.5 font-medium text-text-primary">
            <input type="checkbox" disabled={!status.geminiReady} checked={opts.useGeminiExtras} onChange={(e) => setOpts((o) => ({ ...o, useGeminiExtras: e.target.checked }))} />
            Draft missing extras with Gemini
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!hasAnyDocx || !!busy || !!job?.running} onClick={startUpload} className={btnPrimary}>
            {busy === 'docx' ? 'Uploading files…' : job?.running ? 'Building…' : 'Upload & Build Master File'}
          </button>
          {job?.running && (
            <button onClick={stopUpload} className={btnGhost}>Stop</button>
          )}
        </div>

        {job && (
          <div className={`text-xs rounded-xl p-3.5 space-y-1.5 ${job.stage === 'failed' ? 'bg-status-danger-bg text-status-danger-text' : 'bg-sunken text-text-secondary'}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-text-primary">
                {job.running ? `Working (${job.stage})…` : job.stage === 'done' ? 'Build complete' : job.stage === 'stopped' ? 'Stopped' : 'Failed'}
              </p>
              {job.progress?.total > 0 && (
                <span className="tabular-nums font-semibold">{job.progress.done}/{job.progress.total}</span>
              )}
            </div>
            <p>{job.message}</p>
            {job.progress?.total > 0 && (
              <div className="h-1.5 rounded-full bg-border-default overflow-hidden">
                <div className="h-full bg-brand transition-all" style={{ width: `${Math.min(100, Math.round((job.progress.done / job.progress.total) * 100))}%` }} />
              </div>
            )}
            {job.stats && Object.keys(job.stats).length > 0 && (
              <p className="pt-1 tabular-nums">
                {job.stats.topicsParsed !== undefined && `${job.stats.topicsParsed} topics parsed`}
                {job.stats.images && ` · ${job.stats.images.uploaded} images uploaded (${job.stats.images.reused} reused)`}
                {job.stats.peripheralWritten !== undefined && ` · ${job.stats.peripheralWritten} peripheral boxes saved`}
                {job.stats.pyqs && ` · ${job.stats.pyqs.usable} PYQs (${job.stats.pyqs.added} new, ${job.stats.pyqs.updated} updated)`}
                {job.stats.compilationAdded > 0 && ` · ${job.stats.compilationAdded} added from compilation`}
                {job.stats.geminiPyqs && ` · Gemini placed ${job.stats.geminiPyqs.placed}/${job.stats.geminiPyqs.done} PYQs`}
                {job.stats.geminiExtras && ` · Gemini drafted ${job.stats.geminiExtras.done}/${job.stats.geminiExtras.total} extras`}
              </p>
            )}
            {job.warnings?.length > 0 && (
              <details>
                <summary className="cursor-pointer font-semibold text-status-warning-text">{job.warnings.length} warning(s)</summary>
                <ul className="mt-1 space-y-0.5 max-h-40 overflow-y-auto">{job.warnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className={`${card} space-y-3`}>
          <h2 className="font-semibold text-text-primary">Source PDF (optional)</h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            Powers the <b>Original page</b> button on every topic (for PDF-based subjects). Students get one page at a time and never the full file.
          </p>
          {status.sourcePdf ? (
            <p className="text-xs text-status-success-text bg-status-success-bg rounded-lg px-3 py-2">
              {status.sourcePdf.originalName} · {status.sourcePdf.pageCount} pages · {(status.sourcePdf.size / 1048576).toFixed(1)} MB
            </p>
          ) : (
            <p className="text-xs text-status-warning-text bg-status-warning-bg rounded-lg px-3 py-2">Not uploaded yet.</p>
          )}
          <label className={`${btnGhost} inline-block`}>
            {busy === 'pdf' ? 'Uploading…' : status.sourcePdf ? 'Replace PDF' : 'Upload PDF'}
            <input type="file" accept="application/pdf" className="hidden" disabled={!!busy} onChange={(e) => uploadPdf(e.target.files?.[0])} />
          </label>
          <p className="text-[11px] text-text-tertiary">AI drafts use {status.ai}.</p>
        </section>

        <section className={`${card} space-y-3`}>
          <h2 className="font-semibold text-text-primary">Advanced · Import pre-parsed JSON</h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            Optional fallback if you parsed a PDF locally with <code>parse_economy_master.mjs</code>:
          </p>
          <input type="file" accept=".json,application/json" onChange={(e) => { setFile(e.target.files?.[0] || null); setReport(null); }} className="text-xs" />
          <div className="flex flex-wrap gap-3 text-xs text-text-secondary">
            <label className="flex items-center gap-1.5"><input type="radio" checked={mode === 'merge'} onChange={() => setMode('merge')} /> Merge</label>
            <label className="flex items-center gap-1.5"><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={overwriteEdited} onChange={(e) => setOverwriteEdited(e.target.checked)} /> Overwrite hand-edited</label>
          </div>
          <div className="flex gap-2">
            <button disabled={!file || !!busy} onClick={() => run(true)} className={btnGhost}>{busy === 'check' ? 'Checking…' : 'Check first'}</button>
            <button disabled={!file || !!busy} onClick={() => run(false)} className={btnPrimary}>{busy === 'import' ? 'Importing…' : 'Import JSON'}</button>
          </div>
          {report && (
            <div className="text-xs bg-sunken rounded-lg p-3 space-y-1 text-text-secondary">
              <p className="font-bold text-text-primary">{report.dryRun ? 'Check result — nothing written yet' : 'Imported'}</p>
              <p>{report.parsed} topics · {report.created} new · {report.updated} updated · {report.keptEdited} hand-edited kept · {report.hidden} hidden</p>
              {report.errors?.length > 0 && (
                <details><summary className="cursor-pointer text-status-danger-text">{report.errors.length} rows skipped</summary>
                  <ul className="mt-1 space-y-0.5">{report.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                </details>
              )}
            </div>
          )}
        </section>
      </div>

      {err && <p className="text-sm text-status-danger-text">{err}</p>}
    </div>
  );
}

// ============================================================================ themes

function ThemesPanel({ status, onChanged }) {
  const [editing, setEditing] = useState(null); // theme key
  const [jobs, setJobs] = useState({});
  const anyRunning = Object.values(jobs).some((j) => j.running);

  const onChangedRef = useRef(onChanged);
  useEffect(() => { onChangedRef.current = onChanged; }, [onChanged]);
  const wasRunningRef = useRef(false);
  const pollJobs = useCallback(() => adminAiExtrasJobs().then((d) => setJobs(d.jobs)).catch(() => {}), []);
  useEffect(() => { pollJobs(); }, [pollJobs]);
  // While a draft job runs, poll its progress and refresh theme counts; refresh once more on finish.
  useEffect(() => {
    if (!anyRunning) {
      if (wasRunningRef.current) {
        wasRunningRef.current = false;
        onChangedRef.current?.();
      }
      return undefined;
    }
    wasRunningRef.current = true;
    const id = setInterval(() => { pollJobs(); onChangedRef.current?.(); }, 3000);
    return () => { clearInterval(id); };
  }, [anyRunning, pollJobs]);

  return (
    <div className="space-y-2">
      <p className="text-xs text-text-tertiary">
        <b>Draft extras</b> asks the AI ({status.ai}) for the “Conceptual depth”, “Additional facts” and “Peripheral knowledge” on every topic that has none yet.
        Drafts stay hidden from students until you publish them, so spot-check a few in <b>Topics</b> first.
      </p>
      {status.themes.map((t) => (
        <ThemeRow key={t.key} theme={t} banks={status.banks} job={jobs[t.key]} onJobsChanged={pollJobs} open={editing === t.key} onToggle={() => setEditing(editing === t.key ? null : t.key)} onChanged={onChanged} />
      ))}
    </div>
  );
}

function ThemeRow({ theme: t, banks, job, onJobsChanged, open, onToggle, onChanged }) {
  const [form, setForm] = useState({ title: t.title, description: t.description || '', subject: t.pyq?.subject || '', topics: t.pyq?.topics || [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const bank = banks.find((b) => b.subject === form.subject);

  const save = async (patch) => {
    setBusy(true);
    setErr('');
    try {
      await adminUpdateTheme(t.key, patch);
      await onChanged();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const run = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      await Promise.all([onJobsChanged(), onChanged()]);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const empty = t.topicCount - (t.extras.published || 0) - (t.extras.draft || 0);
  const drafts = t.extras.draft || 0;
  const publishDrafts = () => {
    if (!window.confirm(`Publish the AI extras on ${drafts} topic(s) in “${t.title}”? Students will see them straight away.`)) return;
    run(() => adminPublishThemeExtras(t.key));
  };

  return (
    <div className={`${card} !p-0`}>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button onClick={onToggle} className="flex-1 min-w-0 text-left cursor-pointer">
          <p className="font-semibold text-text-primary">{t.title}</p>
          <p className="text-[11px] text-text-tertiary font-semibold">
            {t.topicCount} topics{t.hiddenCount ? ` · ${t.hiddenCount} hidden` : ''} · extras: {t.extras.published || 0} published, {t.extras.draft || 0} draft
            {t.pyq?.topics?.length ? ` · PYQs: ${t.pyq.subject} (${t.pyq.topics.length} topics)` : ''}
          </p>
        </button>
        {job?.running ? (
          <span className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
            ✨ Drafting {job.done + job.failed}/{job.total}{job.failed ? ` (${job.failed} failed)` : ''}
            <button disabled={busy} onClick={() => run(() => adminStopThemeAiExtras(t.key))} className={btnGhost}>Stop</button>
          </span>
        ) : (
          <>
            {empty > 0 && (
              <button disabled={busy} onClick={() => run(() => adminThemeAiExtras(t.key))} className={btnGhost} title="AI-draft Conceptual depth, Additional facts & Peripheral knowledge for topics that have none">
                ✨ Draft extras ({empty})
              </button>
            )}
            {drafts > 0 && (
              <button disabled={busy} onClick={publishDrafts} className={btnGhost}>Publish {drafts} drafts</button>
            )}
          </>
        )}
        <button disabled={busy} onClick={() => save({ isPublished: !t.isPublished })} className={t.isPublished ? `${btn} bg-status-success-bg text-status-success-text` : btnGhost}>
          {t.isPublished ? '● Published' : 'Publish'}
        </button>
        <button onClick={onToggle} className={btnGhost}>{open ? 'Close' : 'Edit'}</button>
      </div>
      {(err || (!job?.running && job?.failed > 0)) && !open && (
        <p className="px-4 pb-3 -mt-1 text-xs text-status-danger-text">
          {err || `Last draft run: ${job.failed} topic(s) failed (${job.errors[job.errors.length - 1]?.error || 'unknown error'}) — click Draft extras again to retry them.`}
        </p>
      )}
      {open && (
        <div className="border-t border-border-default px-4 py-4 grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase text-text-tertiary">Title</label>
            <input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <label className="block text-[11px] font-bold uppercase text-text-tertiary">Short description (shown on the theme page)</label>
            <textarea className={input} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase text-text-tertiary">PYQs tab — Question Bank</label>
            <select className={input} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value, topics: [] })}>
              <option value="">— none (shows “coming soon”) —</option>
              {banks.map((b) => <option key={b.subject} value={b.subject}>{b.subject}</option>)}
            </select>
            {bank && (
              <div className="max-h-48 overflow-y-auto border border-border-default rounded-lg p-2 space-y-1">
                {bank.topics.map((tp) => (
                  <label key={tp} className="flex items-center gap-2 text-xs text-text-secondary">
                    <input
                      type="checkbox"
                      checked={form.topics.includes(tp)}
                      onChange={(e) => setForm({ ...form, topics: e.target.checked ? [...form.topics, tp] : form.topics.filter((x) => x !== tp) })}
                    />
                    {tp}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="md:col-span-2 flex items-center gap-2">
            <button
              disabled={busy}
              onClick={() => save({ title: form.title, description: form.description, pyq: { subject: form.subject, topics: form.topics } })}
              className={btnPrimary}
            >
              {busy ? 'Saving…' : 'Save theme'}
            </button>
            {err && <span className="text-xs text-status-danger-text">{err}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================ topics

function TopicsPanel({ themes, ai }) {
  const [filters, setFilters] = useState({ theme: themes[0]?.key || '', source: '', extras: '', hidden: '', q: '' });
  const [topics, setTopics] = useState(null);
  const [selected, setSelected] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const id = setTimeout(() => {
      setTopics(null);
      adminListTopics(filters).then((d) => setTopics(d.topics)).catch((e) => setErr(e.message));
    }, filters.q ? 300 : 0);
    return () => clearTimeout(id);
  }, [filters]);

  const sel = topics?.find((t) => t._id === selected) || null;
  const replace = (t) => setTopics((list) => list.map((x) => (x._id === t._id ? { ...x, ...t } : x)));

  return (
    <div className="grid lg:grid-cols-[minmax(0,340px)_1fr] gap-4 items-start">
      <div className={`${card} !p-3 space-y-2 lg:sticky lg:top-24`}>
        <select className={input} value={filters.theme} onChange={(e) => setFilters({ ...filters, theme: e.target.value })}>
          <option value="">All themes</option>
          {themes.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}
        </select>
        <div className="grid grid-cols-3 gap-1.5">
          <select className={input} value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })}>
            <option value="">All parts</option>
            {Object.entries(SOURCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select className={input} value={filters.extras} onChange={(e) => setFilters({ ...filters, extras: e.target.value })}>
            <option value="">Extras: any</option>
            <option value="none">No extras</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
          <select className={input} value={filters.hidden} onChange={(e) => setFilters({ ...filters, hidden: e.target.value })}>
            <option value="">Visible</option>
            <option value="only">Hidden</option>
            <option value="all">Both</option>
          </select>
        </div>
        <input className={input} placeholder="Search title or text…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        {err && <p className="text-xs text-status-danger-text">{err}</p>}
        <div className="max-h-[60vh] overflow-y-auto -mx-1">
          {!topics && <div className="py-8 flex justify-center"><LoadingSpinner /></div>}
          {topics?.length === 0 && <p className="text-xs text-text-tertiary p-3">No topics.</p>}
          {topics?.map((t) => (
            <button
              key={t._id}
              onClick={() => setSelected(t._id)}
              className={`w-full text-left px-2.5 py-2 rounded-lg cursor-pointer ${selected === t._id ? 'bg-accent-soft-bg' : 'hover:bg-surface-raised'}`}
            >
              <p className="text-[13px] text-text-primary leading-snug">{t.number != null ? `${t.number}. ` : ''}{t.title}</p>
              <p className="text-[10px] font-semibold text-text-tertiary">
                {SOURCE_LABEL[t.source]} · p.{t.pages.join(',')}
                {t.blocks.length === 0 && <span className="text-status-warning-text"> · empty</span>}
                {t.extrasStatus !== 'none' && <span className={t.extrasStatus === 'published' ? 'text-status-success-text' : 'text-status-warning-text'}> · extras {t.extrasStatus}</span>}
                {t.editedAt && ' · edited'}
                {t.hidden && ' · hidden'}
              </p>
            </button>
          ))}
        </div>
      </div>
      {sel ? <TopicEditor key={sel._id} topic={sel} themes={themes} ai={ai} onSaved={replace} /> : (
        <p className={`${card} text-sm text-text-tertiary`}>Pick a topic to edit its text, move it to another theme, or add the extras.</p>
      )}
    </div>
  );
}

function TopicEditor({ topic, themes, ai, onSaved }) {
  const [title, setTitle] = useState(topic.title);
  const [themeKey, setThemeKey] = useState(topic.themeKey);
  const [body, setBody] = useState(() => blocksToText(topic.blocks));
  const [facts, setFacts] = useState((topic.facts || []).join('\n'));
  const [additionalFacts, setAdditionalFacts] = useState(topic.additionalFacts || '');
  const [research, setResearch] = useState(topic.research || '');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const preview = useMemo(() => textToBlocks(body), [body]);
  const bodyChanged = body !== blocksToText(topic.blocks);

  const save = async (patch, label) => {
    setBusy(label);
    setMsg('');
    try {
      const { topic: t } = await adminUpdateTopic(topic._id, patch);
      onSaved(t);
      setMsg('Saved');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy('');
    }
  };

  const saveAll = (extra = {}) => save({
    title,
    themeKey,
    ...(bodyChanged ? { blocks: preview } : {}),
    facts: facts.split('\n').map((f) => f.trim()).filter(Boolean),
    additionalFacts,
    research,
    ...extra,
  }, 'save');

  const draftAi = async () => {
    setBusy('ai');
    setMsg('');
    try {
      const { topic: t } = await adminAiExtras(topic._id);
      setFacts((t.facts || []).join('\n'));
      setAdditionalFacts(t.additionalFacts || '');
      setResearch(t.research || '');
      onSaved(t);
      setMsg('AI draft ready — check it, then publish');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-start gap-2 justify-between">
        <p className="text-[11px] font-semibold text-text-tertiary">
          {SOURCE_LABEL[topic.source]} · “{topic.sourceTheme}” · #{topic.number ?? '—'} · p.{topic.pages.join(', ')}
          {topic.pyqTags.length > 0 && ` · ${topic.pyqTags.join(', ')}`}
        </p>
        <button disabled={!!busy} onClick={() => save({ hidden: !topic.hidden }, 'hide')} className={btnGhost}>{topic.hidden ? 'Unhide' : 'Hide topic'}</button>
      </div>

      <div className="grid sm:grid-cols-[1fr_220px] gap-2">
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} />
        <select className={input} value={themeKey} onChange={(e) => setThemeKey(e.target.value)}>
          {themes.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}
        </select>
      </div>

      <div className="grid xl:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase text-text-tertiary">Text</label>
          <textarea className={`${input} font-mono text-xs leading-relaxed`} rows={16} value={body} onChange={(e) => setBody(e.target.value)} spellCheck={false} />
          <p className="text-[10px] text-text-tertiary leading-relaxed">
            One line per point. <code>- </code> bullet, two spaces per indent level, <code># </code> sub-heading.
            <code> **bold**</code> <code>{'{g:green}'}</code> <code>{'{c:cyan}'}</code> <code>{'{y:yellow}'}</code> <code>[ok]</code> ✓ <code>[no]</code> ✕ <code>@trap</code> <code>@value</code> <code>@pyq</code> box <code>| a | b |</code> table
          </p>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase text-text-tertiary">Preview</label>
          <div className="border border-border-default rounded-lg p-3 max-h-[26rem] overflow-y-auto">
            <TopicBody blocks={preview} />
          </div>
        </div>
      </div>

      <div className="border-t border-border-default pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-text-primary text-sm">Extras</p>
            <p className="text-[11px] text-text-tertiary">Status: <b>{topic.extrasStatus}</b>. Students only see published extras.</p>
          </div>
          <button disabled={!!busy} onClick={draftAi} className={btnGhost} title={`Uses ${ai}`}>{busy === 'ai' ? 'Drafting…' : '✨ Draft with AI'}</button>
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-text-tertiary">Conceptual depth (teal) · one per line</label>
            <textarea className={input} rows={5} value={facts} onChange={(e) => setFacts(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-text-tertiary">Additional facts (blue) · “Label: text” per line</label>
            <textarea className={input} rows={5} value={additionalFacts} onChange={(e) => setAdditionalFacts(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-text-tertiary">Peripheral knowledge (amber) · “Label: text” per line</label>
            <textarea className={input} rows={5} value={research} onChange={(e) => setResearch(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button disabled={!!busy} onClick={() => saveAll()} className={btnPrimary}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
        {topic.extrasStatus !== 'published' ? (
          <button disabled={!!busy || (!facts.trim() && !additionalFacts.trim() && !research.trim())} onClick={() => saveAll({ extrasStatus: 'published' })} className={btnGhost}>Save & publish extras</button>
        ) : (
          <button disabled={!!busy} onClick={() => saveAll({ extrasStatus: 'draft' })} className={btnGhost}>Unpublish extras</button>
        )}
        {msg && <span className={`text-xs ${msg.startsWith('Saved') || msg.startsWith('AI') ? 'text-status-success-text' : 'text-status-danger-text'}`}>{msg}</span>}
      </div>
    </div>
  );
}

// ============================================================================ PYQ placement

const PYQ_STATUS = [
  ['', 'All'],
  ['placed', 'Placed'],
  ['low', 'AI — low confidence'],
  ['unplaced', 'No topic found'],
  ['untagged', 'Not tagged yet'],
  ['admin', 'Placed by hand'],
];

function PyqsPanel({ themes }) {
  const [filters, setFilters] = useState({ status: '', section: '', q: '' });
  const [data, setData] = useState(null);
  const [tagging, setTagging] = useState(null);   // { job, summary, model }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const themeTitle = useMemo(() => Object.fromEntries(themes.map((t) => [t.key, t.title])), [themes]);

  const load = useCallback(() => adminListPyqs(filters).then(setData).catch((e) => setErr(e.message)), [filters]);
  useEffect(() => {
    const id = setTimeout(() => { setData(null); load(); }, filters.q ? 300 : 0);
    return () => clearTimeout(id);
  }, [filters, load]);

  const loadTagging = useCallback(() => adminPyqTagging().then(setTagging).catch((e) => setErr(e.message)), []);
  useEffect(() => { loadTagging(); }, [loadTagging]);
  const running = !!tagging?.job?.running;
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(loadTagging, 2500);
    return () => clearInterval(id);
  }, [running, loadTagging]);
  // refresh the list once a job finishes
  useEffect(() => { if (tagging?.job && !running) load(); }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (opts, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setErr('');
    try {
      await adminStartPyqTagging(opts);
      await loadTagging();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const sum = tagging?.summary || data?.summary;
  const replace = (id, patch) => setData((d) => ({ ...d, pyqs: d.pyqs.map((q) => (q._id === id ? { ...q, ...patch } : q)) }));

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-text-primary">{getMasterSubject().title} PYQs → Master File topics</p>
            {sum && (
              <p className="text-[11px] text-text-tertiary font-semibold">
                {sum.total} PYQs · {sum.placed} placed · {sum.unplaced} no topic found · {sum.untagged} not tagged yet · {sum.byAdmin} by hand
              </p>
            )}
            {sum?.total === 0 && (
              <p className="text-xs text-status-warning-text mt-1">
                No PYQ bank yet — upload the PYQs Word doc under <b>Upload &amp; Import</b> first.
              </p>
            )}
          </div>
          {running ? (
            <span className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
              ✨ Placing {tagging.job.done + tagging.job.failed}/{tagging.job.total}{tagging.job.failed ? ` (${tagging.job.failed} failed)` : ''}
              <button disabled={busy} onClick={() => adminStopPyqTagging().then(loadTagging)} className={btnGhost}>Stop</button>
            </span>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <button disabled={busy || !sum?.untagged} onClick={() => start({ limit: 3 })} className={btnGhost} title="Tag 3 questions to check the quality first">Try 3</button>
              <button
                disabled={busy || !sum?.untagged}
                onClick={() => start({}, `AI-place ${sum.untagged} untagged PYQ(s) with ${tagging?.model}? Runs in batches of 15.`)}
                className={btnPrimary}
              >
                ✨ AI-place {sum?.untagged || 0} untagged
              </button>
              <button
                disabled={busy || !sum?.total}
                onClick={() => start({ retag: true }, 'Redo every AI placement? Questions you placed by hand are kept.')}
                className={btnGhost}
              >
                Redo AI placements
              </button>
            </div>
          )}
        </div>
        {tagging?.job && !running && tagging.job.finishedAt && (
          <p className="text-[11px] text-text-tertiary">
            Last run: {tagging.job.placed}/{tagging.job.total} placed{tagging.job.failed ? `, ${tagging.job.failed} failed` : ''}.
            {tagging.job.errors?.map((e, i) => <span key={i} className="block text-status-danger-text">{e.error}</span>)}
          </p>
        )}
        <div className="grid sm:grid-cols-[180px_220px_1fr] gap-1.5">
          <select className={input} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            {PYQ_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select className={input} value={filters.section} onChange={(e) => setFilters({ ...filters, section: e.target.value })}>
            <option value="">All sections</option>
            {data?.sections?.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input className={input} placeholder="Search question, year or ref…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        </div>
        {err && <p className="text-xs text-status-danger-text">{err}</p>}
      </div>

      {!data && <div className="py-10 flex justify-center"><LoadingSpinner /></div>}
      {data?.pyqs.length === 0 && <p className={`${card} text-sm text-text-tertiary`}>No PYQs match.</p>}
      {data?.pyqs.length === 500 && <p className="text-[11px] text-text-tertiary">Showing the first 500 — narrow the filters to see the rest.</p>}
      <div className="space-y-2">
        {data?.pyqs.map((q) => <PyqRow key={q._id} q={q} themeTitle={themeTitle} onChanged={(patch) => replace(q._id, patch)} />)}
      </div>
    </div>
  );
}

function PyqRow({ q, themeTitle, onChanged }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const correct = q.options.find((o) => o.key === q.correctKey);
  const conf = q.econTag?.confidence;

  const place = async (topics) => {
    setBusy(true);
    setErr('');
    try {
      const d = await adminPlacePyq(q._id, topics.map((t) => t._id));
      onChanged({ topics: d.pyq.topics, econTag: d.pyq.econTag });
      setAdding(false);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} !p-3.5`}>
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
        <span className="text-text-tertiary">{q.sourceRef?.replace(/^[^:]+:/, '#') || '—'}</span>
        <span className="px-1.5 py-0.5 rounded-md bg-accent-soft-bg text-brand">{q.examSource}</span>
        <span className="text-text-tertiary uppercase tracking-wide">{q.section}</span>
        {q.econTag?.by === 'admin' && <span className="px-1.5 py-0.5 rounded-md bg-status-success-bg text-status-success-text">by hand</span>}
        {q.econTag?.by === 'ai' && conf != null && (
          <span className={`px-1.5 py-0.5 rounded-md ${conf < 0.75 ? 'bg-status-warning-bg text-status-warning-text' : 'bg-sunken text-text-tertiary'}`}>AI {Math.round(conf * 100)}%</span>
        )}
        {!q.econTag?.by && <span className="px-1.5 py-0.5 rounded-md bg-sunken text-text-tertiary">not tagged</span>}
      </div>
      <button onClick={() => setOpen(!open)} className="block w-full text-left mt-1.5 cursor-pointer">
        <p className={`text-sm text-text-primary leading-snug ${open ? 'whitespace-pre-line' : 'line-clamp-2'}`}>
          {[q.questionText, ...(open ? q.statements : [])].join('\n')}
        </p>
      </button>
      {open && (
        <ul className="mt-1 text-[13px] text-text-secondary">
          {q.options.map((o) => <li key={o.key} className={o.key === q.correctKey ? 'font-semibold text-status-success-text' : ''}>({o.key.toLowerCase()}) {o.text}</li>)}
        </ul>
      )}
      {!open && correct && <p className="text-[11px] text-text-tertiary mt-0.5">Answer: ({q.correctKey.toLowerCase()}) {correct.text}</p>}

      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        {q.topics.length === 0 && <span className="text-[11px] text-text-tertiary">No topic.</span>}
        {q.topics.map((t) => (
          <span key={t._id} className="inline-flex items-center gap-1 text-[11px] font-semibold pl-2 pr-1 py-0.5 rounded-md border border-border-default bg-surface text-text-primary">
            <span className="text-text-tertiary">{themeTitle[t.themeKey] || t.themeKey} ·</span> {t.title}
            <span className="text-[9px] text-text-tertiary uppercase">{SOURCE_LABEL[t.source]}</span>
            <button disabled={busy} onClick={() => place(q.topics.filter((x) => x._id !== t._id))} className="px-1 text-text-tertiary hover:text-status-danger-text cursor-pointer" aria-label={`Remove ${t.title}`}>×</button>
          </span>
        ))}
        {!adding && <button disabled={busy} onClick={() => setAdding(true)} className={btnGhost}>+ Topic</button>}
      </div>
      {adding && <TopicPicker exclude={q.topics} themeTitle={themeTitle} onPick={(t) => place([...q.topics, t])} onClose={() => setAdding(false)} />}
      {err && <p className="text-xs text-status-danger-text mt-1">{err}</p>}
    </div>
  );
}

function TopicPicker({ exclude, themeTitle, onPick, onClose }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  useEffect(() => {
    if (q.trim().length < 2) return undefined;
    let alive = true;
    const id = setTimeout(() => adminListTopics({ q }).then((d) => { if (alive) setResults(d.topics.slice(0, 30)); }).catch(() => { if (alive) setResults([]); }), 250);
    return () => { alive = false; clearTimeout(id); };
  }, [q]);
  const taken = new Set(exclude.map((t) => t._id));

  return (
    <div className="mt-2 rounded-xl border border-border-default bg-sunken p-2 space-y-1.5">
      <div className="flex gap-1.5">
        <input autoFocus className={input} placeholder="Search Master File topics…" value={q} onChange={(e) => { const v = e.target.value; setQ(v); if (v.trim().length < 2) setResults([]); }} />
        <button onClick={onClose} className={btnGhost}>Cancel</button>
      </div>
      <div className="max-h-56 overflow-y-auto">
        {results.filter((t) => !taken.has(t._id)).map((t) => (
          <button key={t._id} onClick={() => onPick(t)} className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-surface cursor-pointer">
            <span className="text-[13px] text-text-primary">{t.title}</span>
            <span className="text-[10px] font-semibold text-text-tertiary"> · {themeTitle[t.themeKey] || t.themeKey} · {SOURCE_LABEL[t.source]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
