import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';

// Conceptual vs factual heat map of a theme's PYQs: one row per sub-theme (or topic), one column
// per exam year. Indigo = conceptual, amber = factual, as in PyqTrends; darker = more questions.
// The names stay in view while the years scroll, and every number is printed, so the colour is
// never the only cue. Hover, focus or tap a cell to read it in the line underneath.

const OPEN_KEY = 'master_heatmap_open';
const COLLAPSED = 8;
const SHADE = {
  conceptual: ['', 'bg-indigo-200 dark:bg-indigo-900', 'bg-indigo-400 dark:bg-indigo-700', 'bg-indigo-600 dark:bg-indigo-500'],
  factual: ['', 'bg-amber-200 dark:bg-amber-900', 'bg-amber-400 dark:bg-amber-700', 'bg-amber-600 dark:bg-amber-500'],
};
const shade = (type, n) => SHADE[type][Math.min(n, 3)];
// totals are shaded against the biggest total in the theme
const totalShade = (type, n, max) => (n ? SHADE[type][Math.max(1, Math.ceil((n / max) * 3))] : 'bg-sunken/60');
const ink = (cls) => (/-(600)\b/.test(cls.split(' ')[0]) ? 'text-white' : 'text-ink-900 dark:text-white');
const say = (c, f) => [c && `${c} conceptual`, f && `${f} factual`].filter(Boolean).join(', ') || 'no questions';

export default function PyqHeatmap({ mix, order, onOpenTopic }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(OPEN_KEY) !== '0'; } catch { return true; } });
  const [all, setAll] = useState(false);
  const [read, setRead] = useState('');

  const v = useMemo(() => {
    const rows = new Map();
    for (const q of mix) {
      const r = rows.get(q.row) || { name: q.row, conceptual: 0, factual: 0, years: {}, topicId: null };
      r[q.type] += 1;
      if (q.year) { const y = (r.years[q.year] ||= { conceptual: 0, factual: 0 }); y[q.type] += 1; }
      r.topicId ||= q.topicId;
      rows.set(q.row, r);
    }
    const list = [...rows.values()];
    // sub-themes keep the notes' order; a long list of topics goes by number of questions
    const at = (r) => order.indexOf(r.name);
    list.sort(order.length ? (a, b) => at(a) - at(b) : (a, b) => (b.conceptual + b.factual) - (a.conceptual + a.factual));
    const ys = mix.map((q) => q.year).filter(Boolean);
    const last = Math.max(...ys);
    const years = ys.length ? Array.from({ length: last - Math.min(...ys) + 1 }, (_, i) => last - i) : [];
    const sum = (k) => list.reduce((n, r) => n + r[k], 0);
    return { list, years, con: sum('conceptual'), fac: sum('factual'), max: Math.max(...list.flatMap((r) => [r.conceptual, r.factual])) };
  }, [mix, order]);

  const toggle = () => { setOpen(!open); try { localStorage.setItem(OPEN_KEY, open ? '0' : '1'); } catch { /* private mode */ } };
  const rows = all ? v.list : v.list.slice(0, COLLAPSED);
  const total = v.con + v.fac;
  const pct = (n) => Math.round((n / total) * 100);

  return (
    <section className="overflow-hidden rounded-2xl border border-border-default bg-surface">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3.5 text-left cursor-pointer sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[18px] font-semibold leading-snug text-text-primary">Conceptual or factual: what UPSC asked here</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5"><i aria-hidden className="size-3 rounded-[3px] bg-indigo-600 dark:bg-indigo-500" />Conceptual <b className="tabular-nums text-text-primary">{v.con}</b> ({pct(v.con)}%)</span>
            <span className="inline-flex items-center gap-1.5"><i aria-hidden className="size-3 rounded-[3px] bg-amber-600 dark:bg-amber-500" />Factual <b className="tabular-nums text-text-primary">{v.fac}</b> ({pct(v.fac)}%)</span>
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`size-5 flex-shrink-0 text-text-tertiary transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-border-default pb-3">
          <div className="overflow-x-auto [scrollbar-width:thin]" onMouseLeave={() => setRead('')}>
            <table className="border-separate border-spacing-[2px] px-2 py-2 text-[13px] sm:px-3">
              <thead>
                <tr className="text-[11.5px] font-semibold text-text-tertiary">
                  <th scope="col" className="sticky left-0 z-10 bg-surface px-2 text-left font-semibold">{order.length ? 'Sub-theme' : 'Topic'}</th>
                  <th scope="col" title="Conceptual questions" className="px-1 font-semibold">Con.</th>
                  <th scope="col" title="Factual questions" className="px-1 font-semibold">Fact.</th>
                  <th aria-hidden="true" className="w-2" />
                  {v.years.map((y) => <th key={y} scope="col" className="px-0.5 font-semibold tabular-nums"><span className="sr-only">{y}</span><span aria-hidden="true">’{String(y).slice(2)}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row" className="sticky left-0 z-10 w-36 min-w-36 bg-surface pr-2 text-left font-medium sm:w-72 sm:min-w-72">
                      {r.topicId ? (
                        <button type="button" onClick={() => onOpenTopic(r.topicId)} className="w-full rounded-md px-2 py-1.5 text-left leading-snug text-text-primary cursor-pointer hover:bg-sunken hover:text-brand">{r.name}</button>
                      ) : <span className="block px-2 py-1.5 leading-snug text-text-primary">{r.name}</span>}
                    </th>
                    {['conceptual', 'factual'].map((k) => {
                      const cls = totalShade(k, r[k], v.max);
                      return <td key={k} className={`h-9 w-10 min-w-10 rounded-[4px] text-center font-semibold tabular-nums ${cls} ${r[k] ? ink(cls) : 'text-text-tertiary'}`}>{r[k]}</td>;
                    })}
                    <td aria-hidden="true" />
                    {v.years.map((y) => {
                      const c = r.years[y];
                      if (!c) return <td key={y} className="h-9 w-9 min-w-9 rounded-[4px] bg-sunken/60"><span className="sr-only">0</span></td>;
                      const label = `${r.name}, ${y}: ${say(c.conceptual, c.factual)}`;
                      return (
                        <td key={y} className="h-9 w-9 min-w-9 p-0">
                          <button type="button" aria-label={label} onMouseEnter={() => setRead(label)} onFocus={() => setRead(label)} onClick={() => setRead(label)} className="flex h-full min-h-9 w-full gap-[2px] overflow-hidden rounded-[4px] cursor-pointer hover:ring-2 hover:ring-text-primary/50">
                            {['conceptual', 'factual'].map((k) => c[k] > 0 && <span key={k} className={`grid flex-1 place-items-center text-[12px] font-semibold tabular-nums ${shade(k, c[k])} ${ink(shade(k, c[k]))}`}>{c[k]}</span>)}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p role="status" className="min-h-6 px-4 text-[13.5px] text-text-secondary sm:px-5">{read || 'Darker means more questions. Tap a coloured box to read it, or a name to open its notes.'}</p>
          {v.list.length > COLLAPSED && <button type="button" onClick={() => setAll(!all)} className="px-4 py-1.5 text-[13.5px] font-semibold text-brand hover:underline cursor-pointer sm:px-5">{all ? 'Show fewer' : `Show all ${v.list.length}`}</button>}
        </div>
      )}
    </section>
  );
}
