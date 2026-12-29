import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpenText, Clock, Globe, Landmark, Leaf, IndianRupee, Library, Layers } from 'lucide-react';
import { Ring } from '../components/tdh/reader/Reader';
import LoadingSpinner from '../components/LoadingSpinner';
import EconomyMaster from './EconomyMaster';
import { listMasterSubjects, setMasterSubject } from '../lib/economyApi';
import { peekJump, clearJump } from '../lib/studyJump';

// ---------------------------------------------------------------------------
// Master File hub — one card per subject (Economy, Polity, Environment, Geography…).
// When a subject has multiple coaching-brand Master Files (e.g. Vajiram Geography Master File,
// PW Geography Master File), opening the subject shows a picker of those brand Master Files;
// single-file subjects open straight into the reader.
// A jump from My Notes carries only a topic id, so the hub asks the server which subject + brand it is in.
// ---------------------------------------------------------------------------

const CARD = 'rounded-2xl border border-border-default bg-surface shadow-[0_1px_2px_rgba(31,26,20,0.04),0_12px_32px_-22px_rgba(31,26,20,0.18)]';
const WRAP = 'w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8';
const LAST_KEY = 'master_file_subject';
const LAST_BRAND_KEY = 'master_file_brand';

const LOOK = {
  economy: { icon: IndianRupee, strip: 'from-emerald-700 via-emerald-500 to-teal-400', tint: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200', blurb: 'Forum, Part B and Vision notes merged into the 15 syllabus chapters, with PYQs and our research.' },
  polity: { icon: Landmark, strip: 'from-indigo-700 via-indigo-500 to-sky-400', tint: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200', blurb: 'Test notes theme by theme: Constitution, Parliament, judiciary, bodies, local government and more.' },
  environment: { icon: Leaf, strip: 'from-lime-700 via-green-500 to-emerald-400', tint: 'bg-lime-50 text-lime-800 dark:bg-lime-500/15 dark:text-lime-200', blurb: 'Test notes theme by theme: ecology, species, protected areas, pollution, climate change and conventions.' },
  geography: { icon: Globe, strip: 'from-sky-700 via-cyan-500 to-teal-400', tint: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200', blurb: 'Test notes by theme and sub-theme, with maps, tables, traps, peripheral knowledge and UPSC PYQs.' },
};
const COLOR_LOOK = {
  teal: { strip: 'from-teal-700 via-teal-500 to-cyan-400', tint: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200' },
  amber: { strip: 'from-amber-700 via-amber-500 to-yellow-400', tint: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200' },
  rose: { strip: 'from-rose-700 via-rose-500 to-pink-400', tint: 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200' },
  violet: { strip: 'from-violet-700 via-violet-500 to-purple-400', tint: 'bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200' },
  emerald: { strip: 'from-emerald-700 via-emerald-500 to-teal-400', tint: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200' },
  sky: { strip: 'from-sky-700 via-cyan-500 to-teal-400', tint: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200' },
};
const lookOf = (s) => {
  const key = typeof s === 'string' ? s : s?.key;
  if (LOOK[key]) return LOOK[key];
  const c = COLOR_LOOK[s?.color] || COLOR_LOOK.teal;
  return { icon: BookOpenText, ...c, blurb: s?.blurb || '' };
};
const brandLookOf = (subject, brand) => {
  if (brand.isDefault) return lookOf(subject);
  const c = COLOR_LOOK[brand.color] || lookOf(subject);
  return { icon: lookOf(subject).icon || BookOpenText, ...c, blurb: brand.blurb || '' };
};
const brandsOf = (s) => (Array.isArray(s?.brands) && s.brands.length ? s.brands : [{
  key: 'default', title: s.title, blurb: s.blurb || '', color: s.color || '', isDefault: true,
  themeCount: s.themeCount, publishedCount: s.publishedCount, topicCount: s.topicCount, done: s.done, due: s.due,
}]);

export default function MasterFile() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [pickedSubject, setPickedSubject] = useState(null);  // subject whose brand list is open
  const [open, setOpen] = useState(null);                    // { subject, brand, jump }

  useEffect(() => {
    const jump = peekJump('economy_master');
    if (jump) clearJump();
    listMasterSubjects({ topic: jump?.topicId })
      .then((d) => {
        setData(d);
        const lastS = (() => { try { return sessionStorage.getItem(LAST_KEY); } catch { return null; } })();
        const lastB = (() => { try { return sessionStorage.getItem(LAST_BRAND_KEY); } catch { return null; } })();
        const findS = (key) => d.subjects.find((s) => s.key === key);
        const findB = (s, bKey) => brandsOf(s).find((b) => b.key === bKey) || (bKey ? null : brandsOf(s)[0]);
        if (jump) {
          const s = findS(d.topicSubject || 'economy');
          const b = s ? (findB(s, d.topicBrand || 'default') || brandsOf(s)[0]) : null;
          if (s && b) { setMasterSubject(s, b); setOpen({ subject: s, brand: b, jump }); }
          return;
        }
        const s = findS(lastS);
        if (s) {
          const b = findB(s, lastB);
          if (b) { setMasterSubject(s, b); setOpen({ subject: s, brand: b, jump: null }); }
          else if (brandsOf(s).length > 1) setPickedSubject(s);
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  const openBrand = (subject, brand) => {
    setMasterSubject(subject, brand);
    try {
      sessionStorage.setItem(LAST_KEY, subject.key);
      sessionStorage.setItem(LAST_BRAND_KEY, brand.key);
    } catch { /* private mode */ }
    setOpen({ subject, brand, jump: null });
    window.scrollTo({ top: 0 });
  };

  const openSubjectCard = (subject) => {
    const list = brandsOf(subject);
    if (list.length === 1) {
      openBrand(subject, list[0]);
      return;
    }
    setPickedSubject(subject);
    try {
      sessionStorage.setItem(LAST_KEY, subject.key);
      sessionStorage.removeItem(LAST_BRAND_KEY);
    } catch { /* private mode */ }
    window.scrollTo({ top: 0 });
  };

  const backFromReader = () => {
    const subject = open?.subject;
    const hasMany = subject && brandsOf(subject).length > 1;
    try {
      sessionStorage.removeItem(LAST_BRAND_KEY);
      if (!hasMany) sessionStorage.removeItem(LAST_KEY);
    } catch { /* private mode */ }
    setOpen(null);
    window.scrollTo({ top: 0 });
    listMasterSubjects().then((d) => {
      setData(d);
      if (hasMany) {
        const refreshed = d.subjects.find((s) => s.key === subject.key) || null;
        setPickedSubject(refreshed);
      } else {
        setPickedSubject(null);
      }
    }).catch(() => {});
  };

  const backToHub = () => {
    try {
      sessionStorage.removeItem(LAST_KEY);
      sessionStorage.removeItem(LAST_BRAND_KEY);
    } catch { /* private mode */ }
    setPickedSubject(null);
    setOpen(null);
    window.scrollTo({ top: 0 });
    listMasterSubjects().then(setData).catch(() => {});
  };

  if (open) {
    const backLabel = brandsOf(open.subject).length > 1 ? `All ${open.subject.title} Master Files` : 'All Master Files';
    return (
      <EconomyMaster
        key={`${open.subject.key}::${open.brand.key}`}
        initialJump={open.jump}
        onHub={backFromReader}
        hubLabel={backLabel}
      />
    );
  }
  if (error) return <div className="max-w-5xl mx-auto p-6 text-sm text-status-danger-text">{error}</div>;
  if (!data) return <div className="py-24 flex justify-center"><LoadingSpinner /></div>;

  // ---- Brand picker inside a subject with multiple coaching Master Files
  if (pickedSubject) {
    const list = brandsOf(pickedSubject);
    const sLook = lookOf(pickedSubject);
    return (
      <div className={`${WRAP} py-6 sm:py-10 space-y-8 overflow-x-clip`}>
        <button onClick={backToHub} className="inline-flex items-center gap-2 h-10 -mb-3 text-[14px] font-semibold text-text-secondary hover:text-brand cursor-pointer">
          <ArrowLeft className="size-4" /> All Master Files
        </button>
        <header className={`relative overflow-hidden ${CARD} px-5 pt-8 pb-7 sm:px-10 sm:pt-10 sm:pb-9`}>
          <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${sLook.strip}`} />
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft-bg px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand ring-1 ring-brand/15">
                <Layers className="size-3.5" /> {pickedSubject.title} · Choose a Master File
              </p>
              <h1 className="font-display text-[34px] sm:text-[46px] font-semibold leading-[1.05] tracking-[-0.02em] text-text-primary">
                {pickedSubject.title} <span className="text-brand">Master Files</span>
              </h1>
              <p className="text-[16px] sm:text-[17px] leading-7 text-text-secondary">
                Pick which coaching institute’s {pickedSubject.title} Master File you want to revise. Your progress, bookmarks and notes are tracked separately inside each one.
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-6 rounded-2xl border border-border-default bg-page/60 px-5 py-4 self-start lg:self-auto">
              {[[list.length, 'Files'], [pickedSubject.topicCount, 'Topics'], [pickedSubject.due, 'Due today']].map(([n, l]) => (
                <div key={l}>
                  <dd className="text-[22px] font-semibold tabular-nums text-text-primary leading-none">{n}</dd>
                  <dt className="mt-1.5 text-[12px] font-medium text-text-tertiary whitespace-nowrap">{l}</dt>
                </div>
              ))}
            </dl>
          </div>
        </header>

        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {list.map((b) => {
            const look = brandLookOf(pickedSubject, b);
            const Icon = look.icon;
            const pct = b.topicCount ? Math.round((b.done / b.topicCount) * 100) : 0;
            const displayTitle = b.isDefault ? `${pickedSubject.title} Master File` : b.title;
            return (
              <button
                key={b.key}
                onClick={() => openBrand(pickedSubject, b)}
                className={`group relative overflow-hidden text-left ${CARD} p-6 cursor-pointer hover:border-brand/50 hover:-translate-y-0.5 transition-all flex flex-col gap-4 min-h-[220px]`}
              >
                <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${look.strip}`} />
                <div className="flex items-start gap-4">
                  <span className={`grid size-12 place-items-center rounded-xl flex-shrink-0 ${look.tint}`}><Icon className="size-6" /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-[22px] font-semibold text-text-primary leading-tight group-hover:text-brand transition-colors">{displayTitle}</h2>
                    <p className="text-[13.5px] font-semibold text-text-tertiary mt-1">{b.themeCount} themes · {b.topicCount} topics</p>
                  </div>
                  <div className="relative grid place-items-center flex-shrink-0">
                    <Ring value={pct} size={48} done={pct === 100} />
                    <span className="absolute text-[12px] font-bold tabular-nums text-text-primary">{pct}%</span>
                  </div>
                </div>
                {(b.blurb || look.blurb) && <p className="text-[15px] leading-6 text-text-secondary">{b.blurb || look.blurb}</p>}
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  {data.admin && b.publishedCount < b.themeCount && (
                    <span className="text-[12px] font-bold uppercase px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text">
                      {b.publishedCount === 0 ? 'Draft' : `${b.publishedCount}/${b.themeCount} published`}
                    </span>
                  )}
                  {b.due > 0 && <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text"><Clock className="size-3.5" />{b.due} due</span>}
                  {b.done > 0 && <span className="text-[13px] font-semibold text-text-tertiary">{b.done} read</span>}
                  <span className="ml-auto inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand">
                    Open <ArrowRight className="size-4 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const totals = data.subjects.reduce((a, s) => ({ topics: a.topics + s.topicCount, done: a.done + s.done, due: a.due + s.due }), { topics: 0, done: 0, due: 0 });

  return (
    <div className={`${WRAP} py-6 sm:py-10 space-y-8 overflow-x-clip`}>
      <header className={`relative overflow-hidden ${CARD} px-5 pt-8 pb-7 sm:px-10 sm:pt-10 sm:pb-9`}>
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-700 via-indigo-500 to-lime-500" />
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft-bg px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand ring-1 ring-brand/15">
              <Library className="size-3.5" /> Prelims · Revision
            </p>
            <h1 className="font-display text-[34px] sm:text-[46px] font-semibold leading-[1.05] tracking-[-0.02em] text-text-primary">
              Master <span className="text-brand">File</span>
            </h1>
            <p className="text-[16px] sm:text-[17px] leading-7 text-text-secondary">
              One revision file per subject — and multiple coaching-brand editions inside any subject — with your progress, notes and revision dates.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-6 rounded-2xl border border-border-default bg-page/60 px-5 py-4 self-start lg:self-auto">
            {[[data.subjects.length, 'Subjects'], [totals.topics, 'Topics'], [totals.due, 'Due today']].map(([n, l]) => (
              <div key={l}>
                <dd className="text-[22px] font-semibold tabular-nums text-text-primary leading-none">{n}</dd>
                <dt className="mt-1.5 text-[12px] font-medium text-text-tertiary whitespace-nowrap">{l}</dt>
              </div>
            ))}
          </dl>
        </div>
      </header>

      {data.subjects.length === 0 && (
        <p className="text-[15px] text-text-tertiary text-center py-16">No Master File is published yet.</p>
      )}

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {data.subjects.map((s) => {
          const look = lookOf(s);
          const Icon = look.icon;
          const pct = s.topicCount ? Math.round((s.done / s.topicCount) * 100) : 0;
          const list = brandsOf(s);
          return (
            <button
              key={s.key}
              onClick={() => openSubjectCard(s)}
              className={`group relative overflow-hidden text-left ${CARD} p-6 cursor-pointer hover:border-brand/50 hover:-translate-y-0.5 transition-all flex flex-col gap-4 min-h-[230px]`}
            >
              <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${look.strip}`} />
              <div className="flex items-start gap-4">
                <span className={`grid size-12 place-items-center rounded-xl flex-shrink-0 ${look.tint}`}><Icon className="size-6" /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-[23px] font-semibold text-text-primary leading-tight group-hover:text-brand transition-colors">{s.title}</h2>
                  <p className="text-[13.5px] font-semibold text-text-tertiary mt-1">
                    {list.length > 1 ? `${list.length} Master Files · ` : ''}{s.themeCount} themes · {s.topicCount} topics
                  </p>
                </div>
                <div className="relative grid place-items-center flex-shrink-0">
                  <Ring value={pct} size={48} done={pct === 100} />
                  <span className="absolute text-[12px] font-bold tabular-nums text-text-primary">{pct}%</span>
                </div>
              </div>
              {(s.blurb || look.blurb) && <p className="text-[15px] leading-6 text-text-secondary">{s.blurb || look.blurb}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-2">
                {list.length > 1 && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-accent-soft-bg text-brand">
                    <Layers className="size-3.5" />{list.length} editions
                  </span>
                )}
                {data.admin && s.publishedCount < s.themeCount && (
                  <span className="text-[12px] font-bold uppercase px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text">
                    {s.publishedCount === 0 ? 'Draft' : `${s.publishedCount}/${s.themeCount} published`}
                  </span>
                )}
                {s.due > 0 && <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning-text"><Clock className="size-3.5" />{s.due} due</span>}
                {s.done > 0 && <span className="text-[13px] font-semibold text-text-tertiary">{s.done} read</span>}
                <span className="ml-auto inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand">
                  Open <ArrowRight className="size-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
