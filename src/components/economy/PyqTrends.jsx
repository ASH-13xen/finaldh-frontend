import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Target, X } from 'lucide-react';
import { getPyqStats, getMasterSubject, isEconomySubject } from '../../lib/economyApi';

// "What UPSC asks", on every subject's Master File home (hidden while a subject has no PYQs):
//   by year     one column per exam year; tap a year to see only that paper
//   by chapter  ranked bars for the chosen years; tap a chapter to open it
// Conceptual is indigo and factual amber, as in PyqHeatmap. All numbers are printed beside the
// bars, so the chart doubles as its own table.

const RANGES = [
  { key: 'all', label: 'All years' },
  { key: 10, label: 'Last 10' },
  { key: 5, label: 'Last 5' },
];
const TYPES = [
  { key: 'both', label: 'Both' },
  { key: 'conceptual', label: 'Conceptual' },
  { key: 'factual', label: 'Factual' },
];
const KINDS = ['conceptual', 'factual'];
const BAR = { conceptual: 'bg-indigo-600 dark:bg-indigo-500', factual: 'bg-amber-600 dark:bg-amber-500' };
const COLLAPSED = 8;
const STRIP = 72;             // px, tallest year column
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);

function Segmented({ label, items, value, onChange }) {
  return (
    <div className="flex h-9 overflow-hidden rounded-full border border-border-default bg-surface" role="group" aria-label={label}>
      {items.map((x) => (
        <button
          key={x.key}
          type="button"
          onClick={() => onChange(x.key)}
          aria-pressed={value === x.key}
          className={`px-3 text-[13px] font-semibold cursor-pointer transition-colors sm:px-3.5 ${value === x.key ? 'bg-brand text-text-on-accent' : 'text-text-secondary hover:text-text-primary'}`}
        >
          {x.label}
        </button>
      ))}
    </div>
  );
}

export default function PyqTrends({ admin, onOpenTheme }) {
  const [stats, setStats] = useState(null);
  const [range, setRange] = useState('all');
  const [type, setType] = useState('both');
  const [year, setYear] = useState(null);          // one exam year, instead of a range
  const [showAll, setShowAll] = useState(false);
  const [hover, setHover] = useState(null);        // year under the pointer
  const strip = useRef(null);

  useEffect(() => { getPyqStats().then(setStats).catch(() => setStats(false)); }, []);
  // on a phone the years scroll sideways: start at the newest
  useEffect(() => { if (stats && strip.current) strip.current.scrollLeft = strip.current.scrollWidth; }, [stats]);

  const view = useMemo(() => {
    if (!stats?.total) return null;
    const from = range === 'all' ? stats.firstYear : stats.lastYear - range + 1;
    const inScope = (y) => (year ? Number(y) === year : Number(y) >= from);
    const count = (c, k) => (range === 'all' && !year ? c.types[k].total : Object.entries(c.types[k].years).reduce((a, [y, n]) => a + (inScope(y) ? n : 0), 0));
    const kinds = type === 'both' ? KINDS : [type];
    const rows = stats.chapters.map((c, order) => {
      const r = { key: c.key, title: c.title, visible: c.visible, order, conceptual: count(c, 'conceptual'), factual: count(c, 'factual') };
      r.n = kinds.reduce((a, k) => a + r[k], 0);
      r.last = Math.max(0, ...kinds.flatMap((k) => Object.keys(c.types[k].years).map(Number)));
      return r;
    });
    const hasYears = stats.firstYear != null && stats.lastYear != null;
    const years = hasYears ? Array.from({ length: stats.lastYear - stats.firstYear + 1 }, (_, i) => {
      const y = stats.firstYear + i;
      const sum = (k) => stats.chapters.reduce((a, c) => a + (c.types[k].years[y] || 0), 0);
      const o = { y, conceptual: sum('conceptual'), factual: sum('factual') };
      return { ...o, n: kinds.reduce((a, k) => a + o[k], 0), on: inScope(y) };
    }) : [];
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    const placed = rows.filter((r) => r.key).sort((a, b) => b.n - a.n || a.order - b.order);
    return {
      kinds, years, placed, from,
      unplaced: rows.find((r) => !r.key)?.n || 0,
      total: sum('n'), conceptual: sum('conceptual'), factual: sum('factual'),
      max: Math.max(1, ...placed.map((r) => r.n)),
      yearMax: Math.max(1, ...years.map((x) => x.n)),
    };
  }, [stats, range, type, year]);

  if (stats === null) return <div className="h-72 animate-pulse rounded-2xl border border-border-default bg-surface" />;
  if (!view) return null;

  const unit = 'chapter';                          // as the list of cards under the graph is titled
  const rows = showAll ? view.placed : view.placed.slice(0, COLLAPSED);
  const both = view.conceptual + view.factual;
  const read = view.years.find((x) => x.y === (hover ?? year));

  return (
    <section className="overflow-hidden rounded-2xl border border-border-default bg-surface shadow-[0_1px_2px_rgba(31,26,20,0.04),0_12px_32px_-22px_rgba(31,26,20,0.18)]">
      <header className="flex flex-col gap-4 px-5 pt-5 pb-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-tertiary"><Target className="size-3.5" aria-hidden="true" />What UPSC asks</p>
          <h2 className="mt-1 font-display text-[22px] font-semibold leading-tight text-text-primary sm:text-[26px]">Prelims {getMasterSubject().title} questions by {unit}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-text-secondary">
            <span><b className="tabular-nums text-text-primary">{view.total}</b> question{view.total === 1 ? '' : 's'} · {year || (view.years.length ? `${view.from}–${stats.lastYear}` : 'all years')}</span>
            {KINDS.map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5"><i aria-hidden className={`size-3 rounded-[3px] ${BAR[k]}`} />{k === 'conceptual' ? 'Conceptual' : 'Factual'} <b className="tabular-nums text-text-primary">{view[k]}</b> ({pct(view[k], both)}%)</span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented label="Years" items={RANGES} value={year ? null : range} onChange={(k) => { setRange(k); setYear(null); }} />
          <Segmented label="Question type" items={TYPES} value={type} onChange={setType} />
        </div>
      </header>

      {view.years.length > 0 && <div className="border-y border-border-default bg-page/50 px-3 pt-3 pb-2 sm:px-4">
        <div className="flex min-h-7 items-center justify-between gap-3 px-2 text-[13.5px] text-text-secondary">
          <p role="status">
            {read ? <><b className="text-text-primary">{read.y}</b> · {read.n ? `${read.n} question${read.n === 1 ? '' : 's'}` : 'none asked'}{type === 'both' && read.n > 0 ? ` (${read.conceptual} conceptual, ${read.factual} factual)` : ''}</> : 'Questions each year. Tap a year to see only that paper.'}
          </p>
          {year && <button type="button" onClick={() => setYear(null)} className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-border-default bg-surface px-2.5 py-1 text-[13px] font-semibold text-text-secondary cursor-pointer hover:text-text-primary"><X className="size-3.5" aria-hidden="true" />Clear {year}</button>}
        </div>
        <div ref={strip} className="overflow-x-auto [scrollbar-width:thin]" onMouseLeave={() => setHover(null)}>
          <div className="flex items-end gap-[2px] px-1 sm:gap-1">
            {view.years.map((x) => (
              <button
                key={x.y}
                type="button"
                onClick={() => setYear(year === x.y ? null : x.y)}
                onMouseEnter={() => setHover(x.y)}
                onFocus={() => setHover(x.y)}
                onBlur={() => setHover(null)}
                aria-pressed={year === x.y}
                aria-label={`${x.y}: ${x.conceptual} conceptual, ${x.factual} factual`}
                className={`group flex min-w-[26px] flex-1 flex-col items-center gap-1 rounded-md pt-1 cursor-pointer transition-opacity hover:bg-sunken ${x.on ? '' : 'opacity-35 hover:opacity-80'}`}
              >
                <span aria-hidden="true" className="text-[11.5px] font-semibold tabular-nums text-text-secondary">{x.n || ''}</span>
                <span aria-hidden="true" className="flex w-full max-w-7 flex-col justify-end gap-[2px] overflow-hidden rounded-t-[4px] border-b border-border-default px-[3px]" style={{ height: STRIP }}>
                  {[...view.kinds].reverse().map((k) => x[k] > 0 && <span key={k} className={`w-full first:rounded-t-[4px] ${BAR[k]}`} style={{ height: Math.max(3, (x[k] / view.yearMax) * (STRIP - 4)) }} />)}
                </span>
                <span aria-hidden="true" className={`pb-1 text-[11.5px] tabular-nums ${year === x.y ? 'font-bold text-brand' : 'text-text-tertiary'}`}>’{String(x.y).slice(2)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>}

      <div className="px-3 py-3 sm:px-4">
        <ol>
          {rows.map((r, i) => (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => onOpenTheme(r.key)}
                disabled={!r.visible}
                className="group grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-xl px-2 py-2.5 text-left transition-colors enabled:cursor-pointer enabled:hover:bg-surface-raised sm:grid-cols-[1.75rem_15rem_minmax(0,1fr)_13rem] sm:gap-x-3"
              >
                <span className="text-right text-[13.5px] font-semibold tabular-nums text-text-tertiary">{i + 1}</span>
                <span className="text-[14.5px] font-semibold leading-snug text-text-primary group-enabled:group-hover:text-brand">{r.title}</span>
                <span aria-hidden="true" className="col-span-2 col-start-2 row-start-2 flex h-3.5 items-center sm:col-span-1 sm:col-start-auto sm:row-start-auto">
                  <span className="flex h-full gap-[2px] overflow-hidden rounded-r-[4px] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: r.n ? `max(4px, ${(r.n / view.max) * 100}%)` : 0 }}>
                    {view.kinds.map((k) => r[k] > 0 && <span key={k} className={`h-full ${BAR[k]}`} style={{ flex: r[k] }} />)}
                  </span>
                </span>
                <span className="flex items-center justify-end gap-3 whitespace-nowrap text-[13px] tabular-nums text-text-secondary">
                  {type === 'both' && r.n > 0 && KINDS.map((k) => (
                    <span key={k} className="hidden items-center gap-1 sm:inline-flex" title={`${r[k]} ${k}`}><i aria-hidden className={`size-2 rounded-[2px] ${BAR[k]}`} />{r[k]}<span className="sr-only"> {k}</span></span>
                  ))}
                  {!year && <span className="hidden text-text-tertiary sm:inline">{r.last ? `last ${r.last}` : 'never asked'}</span>}
                  <b className="min-w-6 text-right text-[15px] text-text-primary">{r.n}</b>
                  <ArrowRight aria-hidden="true" className="hidden size-3.5 text-brand opacity-0 transition-opacity group-enabled:group-hover:opacity-100 sm:block" />
                </span>
              </button>
            </li>
          ))}
        </ol>

        {view.placed.length > COLLAPSED && (
          <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-1 ml-2 h-9 px-2 text-[14px] font-semibold text-brand cursor-pointer hover:underline">
            {showAll ? `Show the top ${COLLAPSED}` : `Show all ${view.placed.length} ${unit}s`}
          </button>
        )}
        {view.unplaced > 0 && (
          <p className="mx-2 mt-3 border-t border-border-default pt-3 text-[13.5px] leading-relaxed text-text-tertiary">
            <b className="text-text-secondary">{view.unplaced} more ({pct(view.unplaced, view.total)}%)</b> come from mixed sections and aren’t on a {unit} yet.
            {admin && isEconomySubject() && ' Place them with AI in Admin → MCQ Test Data → Syllabus.'}
          </p>
        )}
      </div>
    </section>
  );
}
