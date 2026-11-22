import { useMemo, useState } from 'react';
import { Check, X, Eye, ChevronDown, Lightbulb, BookOpenText, Target, ListChecks, CircleSlash } from 'lucide-react';
import { cn } from '../ui/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';

// Student-side reading components for PYQ & TDH Research. The admin panel keeps using
// ../TdhParts so nothing here changes the admin preview.

/* ------------------------------------------------------------- reading */

// Body copy: reading font, 16–20px, ~1.75 leading. Line length follows the reader's
// Focus/Wide choice (--tdh-measure).
const READ = '[font-family:var(--tdh-read-font)] text-[length:var(--tdh-fs)] leading-[1.75]';
const MEASURE = 'max-w-[var(--tdh-measure,none)]';

/* ------------------------------------------------------------------ text */

const HAS_FIGURE = /[\d₹%]/;

/**
 * Text with the Word file's **bold** key terms. Bold terms that carry a figure (55%, ₹5 lakh,
 * 2020) get a quiet highlighter mark so numbers stand out while revising.
 */
export function Rich({ text, tone = 'default' }) {
  const parts = String(text || '').split(/\*\*(.+?)\*\*/g);
  const strong = {
    default: 'font-semibold text-text-primary',
    research: 'font-semibold text-text-primary',
    note: 'font-semibold text-amber-950 dark:text-amber-100',
  }[tone];
  return parts.map((p, i) => {
    if (!(i % 2)) return <span key={i}>{p}</span>;
    if (HAS_FIGURE.test(p) && tone !== 'note') {
      return (
        <mark key={i} className="tdh-fact rounded-[3px] bg-emerald-100/70 px-[3px] py-px font-semibold text-emerald-950 dark:bg-emerald-900/40 dark:text-emerald-100">
          {p}
        </mark>
      );
    }
    return <strong key={i} className={strong}>{p}</strong>;
  });
}

/** Distinct **bold** terms across blocks, for the quick-revision strip. */
const keyTerms = (blocks, limit = 14) => {
  const seen = new Map();
  for (const b of blocks) {
    for (const p of b.points || []) {
      for (const m of String(p).matchAll(/\*\*(.+?)\*\*/g)) {
        const t = m[1].trim();
        const k = t.toLowerCase();
        const bareFigure = /^[\s~≈<>±+\-–\d.,%₹$]*(lakh|crore|bn|mn|%)?$/i.test(t);
        if (!bareFigure && t.length > 2 && t.length < 48 && !seen.has(k)) seen.set(k, t);
      }
    }
  }
  return [...seen.values()].slice(0, limit);
};

/* -------------------------------------------------------------- question */

const NUMBERED = /^(\d+|[A-D]|[ivx]+)[.)]\s+/i;

export function TypeMark({ type }) {
  if (!type) return null;
  const dot = type === 'Conceptual' ? 'bg-violet-500' : 'bg-sky-500';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-1.5 rounded-full', dot)} />
      {type}
    </span>
  );
}

/** Stem + statements/pairs. Pairs ("1. A - B") become a two-column table. */
export function PyqBody({ text, lines = [], compact = false }) {
  const numbered = lines.filter((l) => NUMBERED.test(l));
  const rest = lines.filter((l) => !NUMBERED.test(l));
  const pairs = /pairs?/i.test(text) && numbered.length >= 2 && numbered.every((l) => / [-–—:] /.test(l));
  const header = text.match(/\(([^()]+?)\s[-–—]\s([^()]+?)\)\s*:?\s*$/);
  const stem = header ? text.slice(0, header.index).replace(/\s+$/, '') + ':' : text;

  return (
    <div className={cn('min-w-0 break-words text-text-primary [font-family:var(--tdh-read-font)]', compact ? 'space-y-3 text-[length:calc(var(--tdh-fs)-2px)] leading-[1.65]' : 'space-y-5 text-[length:calc(var(--tdh-fs)+1px)] leading-[1.7]')}>
      <p className={cn(MEASURE, compact ? 'font-medium' : 'font-medium')}>{pairs ? stem : text}</p>

      {pairs ? (
        <div className="max-w-full overflow-x-auto">
          <table className="w-full border-collapse text-left text-[0.92em]">
            {header && (
              <thead>
                <tr className="border-b border-text-primary/15">
                  <th className="w-10 py-2 pr-2 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-text-tertiary">#</th>
                  <th className="py-2 pr-4 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-text-tertiary">{header[1]}</th>
                  <th className="py-2 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-text-tertiary">{header[2]}</th>
                </tr>
              </thead>
            )}
            <tbody>
              {numbered.map((l) => {
                const [, num] = l.match(NUMBERED);
                const body = l.replace(NUMBERED, '');
                const cut = body.search(/ [-–—:] /);
                return (
                  <tr key={l} className="border-b border-border-subtle last:border-b-0 align-top">
                    <td className="py-2.5 pr-2 tabular-nums text-text-tertiary">{num}</td>
                    <td className="py-2.5 pr-4 font-medium">{body.slice(0, cut)}</td>
                    <td className="py-2.5 text-text-secondary">{body.slice(cut + 3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : numbered.length > 0 && (
        <ol className={cn('border-l-2 border-border-default', compact ? 'space-y-1.5 pl-3.5' : 'space-y-2.5 pl-5')}>
          {numbered.map((l) => {
            const [, num] = l.match(NUMBERED);
            return (
              <li key={l} className="flex gap-3">
                <span className="w-5 shrink-0 tabular-nums text-text-tertiary">{num}.</span>
                <span className="min-w-0">{l.replace(NUMBERED, '')}</span>
              </li>
            );
          })}
        </ol>
      )}

      {rest.map((l) => <p key={l} className={cn(MEASURE, 'font-medium')}>{l}</p>)}
    </div>
  );
}

/** Answer options. Once `answer` is known, the right one and a wrong pick are tinted. */
export function AnswerOptions({ options, picked, answer, onPick, disabled, compact = false }) {
  const done = !!answer;
  // Short options ("Only one", "1 and 2") sit two to a row on wide screens.
  const short = !compact && options.every((o) => String(o.text || '').length <= 48);
  return (
    <div role="radiogroup" className={cn('grid', compact ? 'gap-1.5' : 'gap-2.5', short && 'md:grid-cols-2')}>
      {options.map((o) => {
        const isAnswer = done && o.key === answer;
        const isWrongPick = done && o.key === picked && picked !== answer;
        const muted = done && !isAnswer && !isWrongPick;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={o.key === picked}
            disabled={disabled || done}
            onClick={() => onPick?.(o.key)}
            className={cn(
              'group flex w-full min-w-0 items-start gap-3.5 rounded-lg border text-left transition-colors',
              compact ? 'px-3 py-2 text-[length:calc(var(--tdh-fs)-3px)]' : 'px-4 py-3 text-[length:calc(var(--tdh-fs)-1.5px)]',
              !done && 'cursor-pointer border-border-default bg-surface hover:border-brand/60 hover:bg-accent-soft-bg/60',
              isAnswer && 'border-emerald-600/25 bg-emerald-50/80 dark:border-emerald-400/25 dark:bg-emerald-950/30',
              isWrongPick && 'border-rose-600/20 bg-rose-50/80 dark:border-rose-400/25 dark:bg-rose-950/30',
              muted && 'border-border-subtle bg-surface text-text-tertiary',
            )}
          >
            <span
              className={cn(
                'mt-px grid size-6 shrink-0 place-items-center rounded-md border text-[12px] font-semibold uppercase transition-colors',
                !done && 'border-border-default text-text-secondary group-hover:border-brand group-hover:bg-brand group-hover:text-text-on-accent',
                isAnswer && 'border-emerald-600 bg-emerald-600 text-white',
                isWrongPick && 'border-rose-500 bg-rose-500 text-white',
                muted && 'border-border-subtle text-text-tertiary',
              )}
            >
              {isAnswer ? <Check className="size-3.5" strokeWidth={3} /> : isWrongPick ? <X className="size-3.5" strokeWidth={3} /> : o.key}
            </span>
            <span className={cn('min-w-0 flex-1 leading-relaxed', !muted && 'text-text-primary')}>{o.text}</span>
            {isAnswer && !compact && <span className="hidden shrink-0 pt-0.5 text-[12px] font-medium text-emerald-700 sm:inline dark:text-emerald-300">Correct answer</span>}
            {isWrongPick && !compact && <span className="hidden shrink-0 pt-0.5 text-[12px] font-medium text-rose-600 sm:inline dark:text-rose-300">Your answer</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Result strip at the foot of the question card. */
export function Verdict({ picked, correct, answer, answerText }) {
  const kind = !picked ? 'seen' : correct ? 'right' : 'wrong';
  const Icon = { seen: Eye, right: Check, wrong: X }[kind];
  return (
    <div
      className={cn(
        'flex items-start gap-3 border-t px-5 py-4 sm:px-8',
        kind === 'right' && 'border-emerald-600/15 bg-emerald-50/60 dark:bg-emerald-950/20',
        kind === 'wrong' && 'border-rose-600/15 bg-rose-50/60 dark:bg-rose-950/20',
        kind === 'seen' && 'border-border-default bg-surface-raised',
      )}
    >
      <span
        className={cn(
          'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
          kind === 'right' && 'bg-emerald-600 text-white',
          kind === 'wrong' && 'bg-rose-500 text-white',
          kind === 'seen' && 'bg-sunken text-text-secondary',
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.75} />
      </span>
      <div className="min-w-0 text-[14.5px] leading-6">
        <p className={cn('font-semibold', kind === 'right' ? 'text-emerald-800 dark:text-emerald-300' : kind === 'wrong' ? 'text-rose-700 dark:text-rose-300' : 'text-text-primary')}>
          {kind === 'right' ? 'Correct' : kind === 'wrong' ? `Incorrect — you chose (${picked})` : 'Answer revealed'}
        </p>
        <p className="text-text-secondary">
          Answer <span className="font-semibold text-text-primary">({answer})</span> {answerText}
        </p>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- explanation */

const ELIMINATION = /why not|other|incorrect|exclude|is not|isn't|false|odd one|fail|wrong|not the/i;

function Points({ points, tone, marker = 'dot' }) {
  return (
    <ul className={cn('space-y-3', MEASURE)}>
      {points.map((p, j) => (
        <li key={j} className={cn('flex gap-3 text-text-primary/85', READ)}>
          {marker === 'x' ? (
            <CircleSlash className="mt-[0.5em] size-3.5 shrink-0 text-rose-400" strokeWidth={2.25} />
          ) : (
            <span className={cn('mt-[0.8em] size-[5px] shrink-0 rounded-full', tone === 'research' ? 'bg-teal-600/70' : 'bg-text-tertiary/60')} />
          )}
          <span className="min-w-0"><Rich text={p} tone={tone} /></span>
        </li>
      ))}
    </ul>
  );
}

function Eyebrow({ icon: Icon, children, className }) {
  return (
    <p className={cn('flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em]', className)}>
      {Icon && <Icon className="size-3.5" strokeWidth={2.25} />}
      {children}
    </p>
  );
}

export function Explanation({ title, blocks }) {
  if (!blocks.length) return null;
  return (
    <section id="tdh-sec-expl" aria-labelledby="tdh-expl" className="scroll-mt-[calc(var(--tdh-top,0px)+1.5rem)] space-y-7">
      <header className="space-y-2">
        <Eyebrow icon={ListChecks} className="text-brand">Explanation</Eyebrow>
        {title && <h2 id="tdh-expl" className="font-display text-[26px] sm:text-[30px] font-semibold leading-[1.2] tracking-[-0.01em] text-text-primary">{title}</h2>}
      </header>
      <div className="space-y-8">
        {blocks.map((b, i) => {
          const elim = ELIMINATION.test(b.heading || '');
          return (
            <div key={i} className="grid gap-3 sm:grid-cols-[2.25rem_1fr]">
              <span className="hidden pt-1 font-display text-[15px] tabular-nums text-text-tertiary sm:block">{String(i + 1).padStart(2, '0')}</span>
              <div className="min-w-0 space-y-3">
                {b.heading && (
                  <h3 className="flex flex-wrap items-center gap-2 text-[length:calc(var(--tdh-fs)+0.5px)] font-semibold leading-snug text-text-primary">
                    {b.heading}
                    {elim && <span className="rounded-[4px] bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">Elimination</span>}
                  </h3>
                )}
                <Points points={b.points} marker={elim ? 'x' : 'dot'} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* --------------------------------------------------------- TDH research */

function ResearchBlock({ block, index }) {
  const [open, setOpen] = useState(true);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-b border-border-default last:border-b-0">
      <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-3 py-4 text-left">
        <span className="font-display text-[14px] tabular-nums text-teal-700/70 dark:text-teal-300/70">{String(index + 1).padStart(2, '0')}</span>
        <span className="min-w-0 flex-1 text-[length:calc(var(--tdh-fs)+0.5px)] font-semibold leading-snug text-text-primary group-hover:text-teal-800 dark:group-hover:text-teal-200">{block.heading || 'Research'}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-text-tertiary transition-transform duration-200', open && 'rotate-180')} />
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-5 sm:pl-8">
        <Points points={block.points} tone="research" />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function Research({ blocks, note }) {
  const terms = useMemo(() => keyTerms([...blocks, { points: note }]), [blocks, note]);
  if (!blocks.length && !note.length) return null;
  return (
    <section id="tdh-sec-research" aria-labelledby="tdh-research" className="scroll-mt-[calc(var(--tdh-top,0px)+1.5rem)] space-y-6">
      <header className="flex items-start gap-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-700 text-white dark:bg-teal-600">
          <BookOpenText className="size-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h2 id="tdh-research" className="font-display text-[24px] sm:text-[26px] font-semibold leading-tight tracking-[-0.01em] text-text-primary">TDH Research</h2>
          <p className="mt-0.5 text-[14px] text-text-tertiary">Beyond the question — what else to know around this topic.</p>
        </div>
      </header>

      {blocks.length > 0 && (
        <div className="border-t border-border-default">
          {blocks.map((b, i) => <ResearchBlock key={i} block={b} index={i} />)}
        </div>
      )}

      {note.length > 0 && (
        <aside className="rounded-lg border border-amber-200/70 bg-amber-50/60 px-5 py-4 dark:border-amber-900/50 dark:bg-amber-950/20">
          <Eyebrow icon={Lightbulb} className="mb-3 text-amber-800 dark:text-amber-300">Additional note</Eyebrow>
          <ul className={cn('space-y-3', MEASURE)}>
            {note.map((p, i) => (
              <li key={i} className={cn('flex gap-3 text-amber-950/85 dark:text-amber-50/85', READ, 'text-[length:calc(var(--tdh-fs)-1px)]')}>
                <span className="mt-[0.8em] size-[5px] shrink-0 rounded-full bg-amber-500" />
                <span className="min-w-0"><Rich text={p} tone="note" /></span>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {terms.length > 2 && (
        <div className="space-y-2.5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-text-tertiary">Quick revision · key terms</p>
          <ul className="flex flex-wrap gap-x-1.5 gap-y-2 text-[13.5px]">
            {terms.map((t) => (
              <li key={t} className="rounded-md border border-border-default bg-surface px-2 py-0.5 text-text-secondary">{t}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- practice */

function PracticeItem({ p, index }) {
  const [picked, setPicked] = useState('');
  const right = picked && picked === p.answer;
  return (
    <div className="space-y-4 py-6 first:pt-0 last:pb-0">
      <p className="flex items-center gap-3 text-[12px] font-medium text-text-tertiary">
        <span className="font-semibold text-text-secondary">Practice {index + 1}</span>
        <span className="text-border-default">/</span>
        <TypeMark type={p.type} />
      </p>
      <PyqBody text={p.questionText} lines={p.statements} compact />
      <AnswerOptions options={p.options} picked={picked} answer={picked ? p.answer : ''} onPick={setPicked} compact />
      {picked && (
        <p className={cn('border-l-2 pl-3.5 text-[length:calc(var(--tdh-fs)-3px)] leading-[1.65] [font-family:var(--tdh-read-font)]', MEASURE, right ? 'border-emerald-500 text-text-secondary' : 'border-rose-400 text-text-secondary')}>
          <span className={cn('font-semibold', right ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300')}>
            {right ? 'Correct. ' : `Answer (${p.answer}). `}
          </span>
          {p.why}
        </p>
      )}
    </div>
  );
}

export function Practice({ items }) {
  if (!items.length) return null;
  return (
    <section id="tdh-sec-practice" aria-labelledby="tdh-practice" className="scroll-mt-[calc(var(--tdh-top,0px)+1.5rem)] space-y-5">
      <header className="flex items-start gap-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-text-on-accent">
          <Target className="size-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h2 id="tdh-practice" className="font-display text-[22px] sm:text-[24px] font-semibold leading-tight tracking-[-0.01em] text-text-primary">Practice from TDH Research</h2>
          <p className="mt-0.5 text-[14px] text-text-tertiary">New questions written from the research above.</p>
        </div>
      </header>
      <div className="divide-y divide-border-default rounded-xl border border-border-default bg-surface p-5 sm:p-7">
        {items.map((p, i) => <PracticeItem key={p._id} p={p} index={i} />)}
      </div>
    </section>
  );
}

/** Small progress ring (landing list). */
export function Ring({ value, size = 30, done = false }) {
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="3" className="stroke-sunken" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="3" strokeLinecap="round"
        className={cn('transition-[stroke-dashoffset] duration-700', done ? 'stroke-brand' : 'stroke-brand/80')}
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)}
        style={{ opacity: value ? 1 : 0 }}
      />
    </svg>
  );
}
