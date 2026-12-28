import { useState } from 'react';
import Icon from './Icon';
import { Chip, Modal } from './ui';
import { apiUrl } from '../../lib/apiBase';
import { FORMAT_LABELS, stemBlocks, explanationParts } from '../../lib/questionFormat';

// How a question is shown everywhere (runner, review, admin preview). Questions come from the Word files
// as plain lines; this turns the common UPSC shapes back into something readable: numbered statements,
// List-I / List-II, pairs, Assertion–Reason, and the map picture.

function StemImages({ images, onOpen }) {
  if (!images?.length) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {images.map((src) => (
        <button key={src} type="button" onClick={() => onOpen(src)} className="group relative rounded-xl border border-border-default bg-white p-2 cursor-zoom-in max-w-full" title="Tap to enlarge">
          <img src={apiUrl(src)} alt="Map or figure for this question" loading="lazy" className="max-h-80 w-auto max-w-full object-contain" />
          <span className="absolute bottom-2 right-2 rounded-md bg-black/60 text-white text-[11px] font-bold px-1.5 py-0.5 opacity-80 group-hover:opacity-100">Enlarge</span>
        </button>
      ))}
    </div>
  );
}

function Block({ block, images, onOpen, size, lead, display }) {
  const text = size === 'sm' ? 'text-sm' : 'text-base md:text-[17px]';
  switch (block.kind) {
    case 'label':
      return <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">{block.text}</p>;
    case 'images':
      return <StemImages images={images} onOpen={onOpen} />;
    case 'list':
      return (
        <ol className="flex flex-col gap-2">
          {block.items.map((it) => (
            <li key={it.key} className={`flex gap-3 rounded-lg bg-sunken/70 border border-border-subtle px-3.5 py-2.5 ${text} text-text-primary leading-relaxed`}>
              <span className="shrink-0 font-extrabold text-brand tabular-nums">{it.key}.</span>
              <span>{it.text}</span>
            </li>
          ))}
        </ol>
      );
    case 'pairs':
      return (
        <div className="overflow-x-auto rounded-lg border border-border-default">
          <table className={`w-full ${text} text-left`}>
            {block.header && (
              <thead className="bg-sunken text-xs uppercase tracking-wider text-text-tertiary">
                <tr><th className="px-3 py-2 w-10" /><th className="px-3 py-2 font-extrabold">{block.header[0]}</th><th className="px-3 py-2 font-extrabold">{block.header[1]}</th></tr>
              </thead>
            )}
            <tbody>
              {block.rows.map(([k, l, r]) => (
                <tr key={k} className="border-t border-border-subtle first:border-t-0">
                  <td className="px-3 py-2 font-extrabold text-brand tabular-nums">{k}.</td>
                  <td className="px-3 py-2 text-text-primary">{l}</td>
                  <td className="px-3 py-2 text-text-secondary">{r}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'lists':
      return (
        <div className={`grid gap-3 ${block.lists.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {block.lists.map((l) => (
            <div key={l.which} className="rounded-lg border border-border-default overflow-hidden">
              <div className="bg-sunken px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-text-tertiary">
                List-{l.which}{l.caption ? <span className="normal-case font-semibold tracking-normal"> · {l.caption}</span> : null}
              </div>
              {l.items.length ? (
                <ul className="divide-y divide-border-subtle">
                  {l.items.map((it) => (
                    <li key={it.key} className={`flex gap-3 px-3 py-2 ${text} text-text-primary`}>
                      <span className="shrink-0 font-extrabold text-brand w-5">{it.key}.</span><span>{it.text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-2 text-sm text-text-tertiary italic">{images?.length ? 'Numbered positions on the map below' : 'See the figure'}</p>
              )}
            </div>
          ))}
        </div>
      );
    case 'ar':
      return (
        <div className="flex flex-col gap-2">
          {block.items.map((it, k) => (
            <div key={k} className="flex gap-3 rounded-lg border border-border-default px-3.5 py-2.5">
              <span className="shrink-0 w-7 h-7 rounded-full bg-accent-soft-bg text-brand font-extrabold text-sm flex items-center justify-center">{it.tag}</span>
              <p className={`${text} text-text-primary leading-relaxed`}><span className="font-extrabold">{it.title}: </span>{it.text}</p>
            </div>
          ))}
        </div>
      );
    default:
      // "Select the correct answer using the code given below" is an instruction, not the question
      if (/^(select|choose) the correct (answer|code)|^(use|using) the code/i.test(block.text)) {
        return <p className={`${size === 'sm' ? 'text-xs' : 'text-sm'} font-semibold text-text-tertiary`}>{block.text}</p>;
      }
      // the opening line is the question; later lines ("Which of the statements given above…") a step smaller
      if (lead && display) return <p className="font-display text-[21px] md:text-2xl font-semibold text-text-primary leading-snug">{block.text}</p>;
      return <p className={`${size === 'sm' ? 'text-sm' : lead ? 'text-lg md:text-xl' : 'text-base md:text-lg'} font-semibold text-text-primary leading-relaxed`}>{block.text}</p>;
  }
}

export function QuestionMeta({ q, className = '' }) {
  const crumbs = [q.topic, q.subtopic].filter(Boolean);
  if (!crumbs.length && !q.sourceLabel && !q.format) return null;
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {crumbs.length > 0 && (
        <span className="text-xs font-semibold text-text-tertiary flex items-center gap-1 min-w-0">
          <Icon name="layers" className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{crumbs.join(' › ')}</span>
        </span>
      )}
      {q.sourceLabel && <Chip tone={/^Expected/i.test(q.sourceLabel) ? 'warning' : 'brand'}>{q.sourceLabel}</Chip>}
      {q.format && q.format !== 'direct' && FORMAT_LABELS[q.format] && <Chip>{FORMAT_LABELS[q.format]}</Chip>}
    </div>
  );
}

// The stem with its pictures. Pictures go where the text says "(See the map below.)", otherwise after the stem.
// display: the opening line in the large serif face (the Abhyas practice screen).
export default function QuestionBody({ q, size = 'lg', showMeta = false, display = false }) {
  const [zoom, setZoom] = useState(null);
  const blocks = stemBlocks(q?.questionText || '', q?.format);
  const imagesPlaced = blocks.some((b) => b.kind === 'images');
  return (
    <div className="flex flex-col gap-3.5">
      {showMeta && <QuestionMeta q={q} />}
      {blocks.map((b, k) => <Block key={k} block={b} images={q.images} onOpen={setZoom} size={size} lead={k === 0} display={display} />)}
      {!imagesPlaced && <StemImages images={q.images} onOpen={setZoom} />}
      {zoom && (
        <Modal title="Figure" onClose={() => setZoom(null)} width="max-w-4xl">
          <div className="bg-white rounded-lg p-2 flex justify-center">
            <img src={apiUrl(zoom)} alt="Map or figure, enlarged" className="max-h-[75vh] w-auto max-w-full object-contain" />
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- explanation ----------
// The new files write the explanation as "• " bullets: a Background line, a line per option or statement,
// extra facts, an "Exam tip:" and a "Key check:" line. Older questions have free text.
function Bullets({ items }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((t, k) => (
        <li key={k} className="flex gap-2.5 text-[15px] text-text-secondary leading-relaxed">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-text-tertiary shrink-0" /><span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function ExplanationPanel({ explanation, verified, alsoAsked = [], examSource, compact = false }) {
  const parts = explanationParts(explanation);
  const sources = [examSource, ...alsoAsked].filter(Boolean);
  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">Explanation</p>
      {verified && <Chip tone="success"><Icon name="check" className="w-3 h-3" strokeWidth={3} /> Answer verified with the official key</Chip>}
    </div>
  );
  return (
    <div className={`rounded-xl bg-sunken border border-border-default ${compact ? 'px-4 py-3' : 'px-5 py-4'} flex flex-col gap-3`}>
      {head}
      {parts.plain !== undefined ? (
        <p className="text-base text-text-secondary leading-relaxed whitespace-pre-wrap">{parts.plain || 'No explanation has been added for this question yet.'}</p>
      ) : (
        <>
          {parts.background.length > 0 && (
            <div className="rounded-lg bg-surface border border-border-subtle px-3.5 py-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-text-tertiary mb-1">Background</p>
              <p className="text-[15px] text-text-secondary leading-relaxed">{parts.background.join(' ')}</p>
            </div>
          )}
          {parts.reasoning.length > 0 && (
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-text-tertiary mb-1.5">Why this answer</p>
              <Bullets items={parts.reasoning} />
            </div>
          )}
          {parts.facts.length > 0 && (
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-text-tertiary mb-1.5">Worth remembering</p>
              <Bullets items={parts.facts} />
            </div>
          )}
          {parts.tip.length > 0 && (
            <div className="rounded-lg bg-accent-soft-bg border border-accent-soft-border px-3.5 py-2.5 flex gap-2.5">
              <Icon name="sparkles" className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <p className="text-[15px] text-text-primary leading-relaxed"><b>Exam tip: </b>{parts.tip.join(' ')}</p>
            </div>
          )}
          {parts.check.length > 0 && (
            <p className="text-xs text-text-tertiary flex gap-1.5"><Icon name="info" className="w-3.5 h-3.5 shrink-0 mt-px" /><span><b>Answer key:</b> {parts.check.join(' ')}</span></p>
          )}
        </>
      )}
      {sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-text-tertiary">{sources.length > 1 ? 'Asked in:' : 'Appeared in:'}</span>
          {sources.map((s) => <Chip key={s} tone={/^Expected/i.test(s) ? 'warning' : 'brand'}>{s}</Chip>)}
        </div>
      )}
    </div>
  );
}

// "How others answered": the share of students picking each option (first answers only).
export function CommunityBars({ community, options = [], correctOption, selectedOption }) {
  if (!community) return null;
  if (!community.enough) {
    return (
      <p className="text-xs text-text-tertiary flex items-center gap-1.5">
        <Icon name="activity" className="w-3.5 h-3.5" />
        How others answered appears once 5 students have tried this question{community.attempts ? ` (${community.attempts} so far)` : ''}.
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-border-default px-4 py-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">How others answered</p>
        <span className="text-xs font-semibold text-text-secondary">
          <b className="text-text-primary">{community.correctPct}%</b> got it right · {community.attempts} students
          {community.avgSeconds ? ` · avg ${community.avgSeconds}s` : ''}
        </span>
      </div>
      {options.map((o) => {
        const p = community.options?.[o.label] ?? 0;
        const right = o.label === correctOption;
        const mine = o.label === selectedOption;
        return (
          <div key={o.label} className="flex items-center gap-2.5">
            <span className={`w-5 text-sm font-extrabold ${right ? 'text-status-success-text' : 'text-text-tertiary'}`}>{o.label}</span>
            <div className="flex-1 h-2.5 rounded-full bg-sunken overflow-hidden">
              <div className={`h-full rounded-full ${right ? 'bg-status-success-text' : mine ? 'bg-status-danger-text' : 'bg-text-tertiary/50'}`} style={{ width: `${p}%` }} />
            </div>
            <span className="w-10 text-right text-xs font-bold tabular-nums text-text-secondary">{p}%</span>
            <span className="w-14 text-[11px] font-bold text-text-tertiary">{mine ? 'you' : ''}</span>
          </div>
        );
      })}
    </div>
  );
}
