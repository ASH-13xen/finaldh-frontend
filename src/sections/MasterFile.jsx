import { useEffect, useState } from 'react';
import { ArrowRight, BookOpenText, Clock, Globe, Landmark, Leaf, IndianRupee, Library } from 'lucide-react';
import { Ring } from '../components/tdh/reader/Reader';
import LoadingSpinner from '../components/LoadingSpinner';
import EconomyMaster from './EconomyMaster';
import { listMasterSubjects, setMasterSubject } from '../lib/economyApi';
import { peekJump, clearJump } from '../lib/studyJump';

// ---------------------------------------------------------------------------
// Master File hub — one card per subject (Economy, Polity, Environment…). Opening a subject shows
// the Master File study screen (EconomyMaster) for it; "All Master Files" comes back here.
// A jump from My Notes carries only a topic id, so the hub asks the server which subject it is in.
// ---------------------------------------------------------------------------

const CARD = 'rounded-2xl border border-border-default bg-surface shadow-[0_1px_2px_rgba(31,26,20,0.04),0_12px_32px_-22px_rgba(31,26,20,0.18)]';
const WRAP = 'w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8';
const LAST_KEY = 'master_file_subject';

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

export default function MasterFile() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);          // { subject, jump }

  useEffect(() => {
    const jump = peekJump('economy_master');
    if (jump) clearJump();
    listMasterSubjects({ topic: jump?.topicId })
      .then((d) => {
        setData(d);
        const last = (() => { try { return sessionStorage.getItem(LAST_KEY); } catch { return null; } })();
        const pick = (key) => d.subjects.find((s) => s.key === key);
        // a note's topic wins; otherwise reopen the subject this tab last showed
        const subject = (jump && pick(d.topicSubject || 'economy')) || pick(last);
        if (subject) { setMasterSubject(subject); setOpen({ subject, jump: jump || null }); }
      })
      .catch((e) => setError(e.message));
  }, []);

  const openSubject = (subject) => {
    setMasterSubject(subject);
    try { sessionStorage.setItem(LAST_KEY, subject.key); } catch { /* private mode */ }
    setOpen({ subject, jump: null });
    window.scrollTo({ top: 0 });
  };
  const backToHub = () => {
    try { sessionStorage.removeItem(LAST_KEY); } catch { /* private mode */ }
    setOpen(null);
    window.scrollTo({ top: 0 });
    listMasterSubjects().then(setData).catch(() => {});   // progress may have moved
  };

  if (open) return <EconomyMaster key={open.subject.key} initialJump={open.jump} onHub={backToHub} />;
  if (error) return <div className="max-w-5xl mx-auto p-6 text-sm text-status-danger-text">{error}</div>;
  if (!data) return <div className="py-24 flex justify-center"><LoadingSpinner /></div>;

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
              One revision file per subject: every test topic arranged theme by theme, with your progress, notes and revision dates.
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
          return (
            <button
              key={s.key}
              onClick={() => openSubject(s)}
              className={`group relative overflow-hidden text-left ${CARD} p-6 cursor-pointer hover:border-brand/50 hover:-translate-y-0.5 transition-all flex flex-col gap-4 min-h-[230px]`}
            >
              <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${look.strip}`} />
              <div className="flex items-start gap-4">
                <span className={`grid size-12 place-items-center rounded-xl flex-shrink-0 ${look.tint}`}><Icon className="size-6" /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-[23px] font-semibold text-text-primary leading-tight group-hover:text-brand transition-colors">{s.title}</h2>
                  <p className="text-[13.5px] font-semibold text-text-tertiary mt-1">{s.themeCount} themes · {s.topicCount} topics</p>
                </div>
                <div className="relative grid place-items-center flex-shrink-0">
                  <Ring value={pct} size={48} done={pct === 100} />
                  <span className="absolute text-[12px] font-bold tabular-nums text-text-primary">{pct}%</span>
                </div>
              </div>
              {(s.blurb || look.blurb) && <p className="text-[15px] leading-6 text-text-secondary">{s.blurb || look.blurb}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-2">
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
