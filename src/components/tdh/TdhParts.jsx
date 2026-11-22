import { useState } from 'react';

// Shared pieces of PYQ & TDH Research (student page + admin preview).

/** Text with the Word file's bold key terms ("**…**"). */
export function Rich({ text, strongClass = 'font-semibold text-text-primary' }) {
  const parts = String(text || '').split(/\*\*(.+?)\*\*/g);
  return parts.map((p, i) => (i % 2 ? <strong key={i} className={strongClass}>{p}</strong> : <span key={i}>{p}</span>));
}

const TYPE_STYLE = {
  Factual: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900',
  Conceptual: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900',
};

export function TypeChip({ type }) {
  if (!type) return null;
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11.5px] font-semibold ${TYPE_STYLE[type] || 'bg-sunken text-text-secondary border-border-default'}`}>{type}</span>;
}

const NUMBERED = /^(\d+|[A-D]|[ivx]+)[.)]\s+/i;

/**
 * The PYQ body: stem, then its lines. "Consider the following pairs" with "1. A - B" lines turns
 * into a two-column table (header from "(Economic activity - Sector)" when the stem has one).
 */
export function QuestionBody({ text, lines = [], size = 'base' }) {
  const numbered = lines.filter((l) => NUMBERED.test(l));
  const rest = lines.filter((l) => !NUMBERED.test(l));
  const pairs = /pairs?/i.test(text) && numbered.length >= 2 && numbered.every((l) => / [-–—:] /.test(l));
  const header = text.match(/\(([^()]+?)\s[-–—]\s([^()]+?)\)\s*:?\s*$/);
  const textCls = size === 'sm' ? 'text-sm leading-6' : size === 'lg' ? 'text-base sm:text-[17px] leading-[1.75]' : 'text-[15.5px] sm:text-base leading-7';
  const stemCls = size === 'lg' ? 'font-semibold tracking-[-0.005em]' : 'font-medium';

  return (
    <div className={`space-y-4 text-text-primary break-words ${textCls}`}>
      <p className={stemCls}>{text}</p>
      {pairs ? (
        <div className="max-w-full overflow-x-auto rounded-xl border border-border-default">
          <table className="w-full text-left text-[0.94em] border-collapse">
            {header && (
              <thead className="bg-sunken/70 text-text-tertiary text-[11px] uppercase tracking-[0.08em]">
                <tr className="border-b border-border-default"><th className="pl-4 pr-2 py-2.5 w-10 font-semibold" /><th className="px-3 py-2.5 font-semibold">{header[1]}</th><th className="px-3 py-2.5 font-semibold">{header[2]}</th></tr>
              </thead>
            )}
            <tbody className="divide-y divide-border-default/70">
              {numbered.map((l) => {
                const [, num] = l.match(NUMBERED);
                const body = l.replace(NUMBERED, '');
                const cut = body.search(/ [-–—:] /);
                return (
                  <tr key={l} className="align-top hover:bg-sunken/40 transition-colors">
                    <td className="pl-4 pr-2 py-2.5 font-semibold text-text-tertiary tabular-nums">{num}.</td>
                    <td className="px-3 py-2.5 font-medium">{body.slice(0, cut)}</td>
                    <td className="px-3 py-2.5 text-text-secondary">{body.slice(cut + 3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : numbered.length > 0 && (
        <ol className="divide-y divide-border-default/70 bg-sunken/40 border border-border-default rounded-xl px-4 py-1">
          {numbered.map((l) => {
            const [, num] = l.match(NUMBERED);
            return (
              <li key={l} className="flex gap-3 py-2">
                <span className="shrink-0 min-w-[1.25rem] font-semibold text-text-tertiary tabular-nums">{num}.</span>
                <span>{l.replace(NUMBERED, '')}</span>
              </li>
            );
          })}
        </ol>
      )}
      {rest.map((l) => <p key={l} className={stemCls}>{l}</p>)}
    </div>
  );
}

/** Option buttons. `picked`/`answer` set → coloured result. */
export function Options({ options, picked, answer, onPick, disabled, size = 'base' }) {
  const done = !!answer;
  return (
    <div className={`grid ${size === 'sm' ? 'gap-2' : 'gap-2.5'}`}>
      {options.map((o) => {
        const isAnswer = done && o.key === answer;
        const isWrongPick = done && o.key === picked && picked !== answer;
        const cls = isAnswer
          ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-100'
          : isWrongPick
            ? 'border-rose-200 bg-rose-50/80 text-rose-950 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-100'
            : done
              ? 'border-border-default bg-surface text-text-tertiary'
              : 'group border-border-default bg-surface hover:border-brand hover:bg-accent-soft-bg hover:shadow-sm text-text-primary cursor-pointer';
        return (
          <button
            key={o.key}
            type="button"
            disabled={disabled || done}
            onClick={() => onPick?.(o.key)}
            className={`flex items-start gap-3.5 w-full min-w-0 text-left border rounded-xl transition-all ${size === 'sm' ? 'text-sm px-3.5 py-2.5' : 'text-[15.5px] px-4 py-3'} ${cls}`}
          >
            <span className={`shrink-0 w-7 h-7 rounded-lg grid place-items-center text-xs font-bold uppercase border transition-colors ${isAnswer ? 'bg-emerald-600 border-emerald-600 text-white' : isWrongPick ? 'bg-rose-500 border-rose-500 text-white' : done ? 'border-border-default text-text-tertiary' : 'border-border-default text-text-secondary bg-sunken/60 group-hover:bg-brand group-hover:border-brand group-hover:text-text-on-accent'}`}>
              {isAnswer ? '✓' : isWrongPick ? '✕' : o.key}
            </span>
            <span className="pt-[3px] leading-relaxed break-words min-w-0">{o.text}</span>
            {isAnswer && <span className="hidden sm:inline ml-auto shrink-0 pt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Correct answer</span>}
            {isWrongPick && <span className="hidden sm:inline ml-auto shrink-0 pt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300">Your answer</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Headed bullet blocks (explanation / TDH Research). */
export function Blocks({ blocks, tone = 'neutral' }) {
  const head = tone === 'research' ? 'text-teal-800 dark:text-teal-300' : 'text-violet-800 dark:text-violet-300';
  const dot = tone === 'research' ? 'bg-teal-500' : 'bg-violet-500';
  const strong = tone === 'research' ? 'font-semibold text-teal-900 dark:text-teal-200' : 'font-semibold text-text-primary';
  return (
    <div className="space-y-5">
      {blocks.map((b, i) => (
        <div key={i}>
          {b.heading && <h4 className={`font-display text-[17px] font-semibold mb-2 ${head}`}>{b.heading}</h4>}
          <ul className="space-y-2">
            {b.points.map((p, j) => (
              <li key={j} className="flex gap-3 text-[15px] leading-7 text-text-secondary">
                <span className={`shrink-0 mt-[11px] w-1.5 h-1.5 rounded-full ${dot}`} />
                <span><Rich text={p} strongClass={strong} /></span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function NoteBox({ note }) {
  if (!note?.length) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-900 px-4 py-3.5">
      <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-2">💡 Additional note</p>
      <ul className="space-y-2">
        {note.map((p, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-7 text-amber-950/90 dark:text-amber-100/90">
            <span className="shrink-0 mt-[11px] w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span><Rich text={p} strongClass="font-semibold text-amber-950 dark:text-amber-100" /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One practice MCQ the student answers on the spot. */
export function PracticeMcq({ p, index }) {
  const [picked, setPicked] = useState('');
  return (
    <div className="rounded-2xl border border-border-default bg-surface p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-extrabold text-text-tertiary">Practice {index + 1}</span>
        <TypeChip type={p.type} />
      </div>
      <QuestionBody text={p.questionText} lines={p.statements} size="sm" />
      <Options options={p.options} picked={picked} answer={picked ? p.answer : ''} onPick={setPicked} size="sm" />
      {picked && (
        <p className={`text-sm leading-6 rounded-xl px-3 py-2 ${picked === p.answer ? 'bg-status-success-bg text-status-success-text' : 'bg-status-danger-bg text-status-danger-text'}`}>
          <strong>{picked === p.answer ? 'Correct.' : `Answer: (${p.answer}).`}</strong> {p.why}
        </p>
      )}
    </div>
  );
}
