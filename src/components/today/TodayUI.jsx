import Icon from '../mcq/Icon';

// Today's "Tick what you read" opens the tracker straight at one course and file (read by ProgressSection)
export const PROGRESS_OPEN_KEY = 'progress_open';

// The pieces every page of the "one clear next step" layout is built from (design: canvas idea 1). Each page
// starts with PageIntro, then one NextStep card, then everything else under SectionLabel headings.

export function PageIntro({ kicker, title, text, actions }) {
  return (
    <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div className="min-w-0">
        {kicker && <p className="text-sm font-semibold text-text-secondary">{kicker}</p>}
        <h1 className={`${kicker ? 'mt-1.5 ' : ''}text-3xl md:text-[42px] md:leading-[1.1] font-display font-bold text-text-primary tracking-tight`}>{title}</h1>
        {text && <p className="mt-2 text-base text-text-secondary max-w-2xl leading-relaxed">{text}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

export function SectionLabel({ children, action }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mb-3">
      <h2 className="text-[13px] font-extrabold uppercase tracking-[0.08em] text-text-tertiary">{children}</h2>
      {action}
    </div>
  );
}

// A big button and a quiet one, the same everywhere
export function StepButton({ children, onClick, quiet = false, disabled = false, icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 min-h-12 px-6 rounded-xl text-[15px] font-extrabold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-page ${quiet
        ? 'bg-surface border border-border-default text-text-primary hover:bg-surface-raised'
        : 'bg-brand hover:bg-brand-hover text-text-on-accent shadow-sm'}`}
    >
      {icon && <Icon name={icon} className="w-4 h-4" />}
      {children}
    </button>
  );
}

// "Your next step": the one thing to do now. `aside` sits on the right (a ring, a figure); it drops below on phones.
export function NextStep({ label = 'Your next step', title, text, primary, secondary, aside, loading = false }) {
  if (loading) {
    return (
      <section className="bg-surface border border-border-default rounded-[20px] p-6 md:p-7 animate-pulse" aria-busy="true">
        <div className="h-5 w-28 rounded-full bg-sunken" />
        <div className="mt-4 h-8 w-2/3 rounded-lg bg-sunken" />
        <div className="mt-3 h-4 w-1/2 rounded bg-sunken" />
        <div className="mt-6 h-12 w-48 rounded-xl bg-sunken" />
      </section>
    );
  }
  return (
    <section className="bg-surface border border-border-default rounded-[20px] p-6 md:p-7 flex flex-wrap items-center gap-6 md:gap-7" aria-label={label}>
      <div className="flex-[999_1_360px] min-w-0 flex flex-col gap-2.5">
        <span className="self-start px-2.5 py-1 rounded-full bg-accent-soft-bg border border-accent-soft-border text-brand text-xs font-extrabold">{label}</span>
        <h2 className="text-2xl md:text-[30px] md:leading-tight font-display font-semibold text-text-primary">{title}</h2>
        {text && <p className="text-base leading-relaxed text-text-secondary">{text}</p>}
        {(primary || secondary) && <div className="flex flex-wrap gap-3 mt-2">{primary}{secondary}</div>}
      </div>
      {aside && <div className="flex-[1_1_200px] flex flex-col items-center gap-2">{aside}</div>}
    </section>
  );
}

// A ring for "14 of 30 today" style figures
export function ProgressRing({ value, max, big, small, label }) {
  const r = 62;
  const circ = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <svg width="148" height="148" viewBox="0 0 148 148" role="img" aria-label={label}>
      <circle cx="74" cy="74" r={r} fill="none" strokeWidth="14" className="stroke-sunken" />
      <circle cx="74" cy="74" r={r} fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-brand"
        strokeDasharray={`${(circ * pct).toFixed(1)} ${circ.toFixed(1)}`} transform="rotate(-90 74 74)" />
      <text x="74" y="72" textAnchor="middle" className="fill-text-primary font-display" fontSize="34" fontWeight="700">{big}</text>
      <text x="74" y="96" textAnchor="middle" className="fill-text-secondary" fontSize="13" fontWeight="600">{small}</text>
    </svg>
  );
}

// A smaller card for "Also waiting for you"
export function WaitingCard({ kind, title, text, action, onClick }) {
  return (
    <div className="flex flex-col gap-2 p-5 bg-surface border border-border-default rounded-2xl">
      <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-text-tertiary">{kind}</p>
      <p className="text-[17px] font-extrabold leading-snug text-text-primary">{title}</p>
      {text && <p className="text-sm leading-relaxed text-text-secondary">{text}</p>}
      <button type="button" onClick={onClick}
        className="self-start mt-auto inline-flex items-center gap-1.5 min-h-11 px-4 rounded-[10px] border border-accent-soft-border bg-accent-soft-bg text-brand text-sm font-extrabold cursor-pointer hover:bg-accent-soft-border/40">
        {action}<Icon name="arrowRight" className="w-4 h-4" />
      </button>
    </div>
  );
}

// One row of "Everything you have"
export function PartRow({ name, what, status, tone = 'plain', onOpen }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 border-t border-border-subtle first:border-t-0">
      <div className="flex-[1_1_240px] min-w-0">
        <p className="text-base font-extrabold text-text-primary">{name}</p>
        <p className="text-sm text-text-secondary">{what}</p>
      </div>
      {status && (
        <span className={`px-3 py-1 rounded-full text-[13px] font-bold whitespace-nowrap border ${tone === 'ok'
          ? 'bg-accent-soft-bg text-brand border-accent-soft-border'
          : 'bg-sunken text-text-secondary border-border-default'}`}>{status}</span>
      )}
      <button type="button" onClick={onOpen} className="min-w-[70px] text-right text-sm font-extrabold text-brand hover:underline cursor-pointer">Open</button>
    </div>
  );
}
