import { quoteLines } from '../../lib/quoteText';

// A saved quote shown as clean, readable lines: bullets with their text, sub-points indented,
// numbered points as small headings, paragraphs with a little space between them.
// "Gulamgiri: drew parallels…" → the lead-in in bold.
const withLead = (text) => {
  const m = text.match(/^([^:]{2,40}?)\s*:\s+(.+)$/);
  if (!m || /https?$/i.test(m[1])) return text;
  return <><strong className="font-semibold text-text-primary">{m[1]}:</strong> {m[2]}</>;
};

export default function QuoteText({ text, className = '' }) {
  const lines = quoteLines(text);
  return (
    <div className={`space-y-1.5 ${className}`}>
      {lines.map((l, i) => {
        if (l.kind === 'bullet') {
          return (
            <div key={i} className="flex gap-2.5" style={{ paddingLeft: `${l.depth * 1.25}rem` }}>
              <span aria-hidden="true" className="flex h-[1.65em] w-2 flex-shrink-0 items-center justify-center text-brand">
                <span className={l.depth ? 'size-[6px] rounded-full border-[1.5px] border-current' : 'size-[6px] rounded-full bg-current'} />
              </span>
              <p className="min-w-0 flex-1">{withLead(l.text)}</p>
            </div>
          );
        }
        if (l.kind === 'numbered') {
          return (
            <p key={i} className={`font-semibold text-text-primary ${i ? 'pt-2' : ''}`}>
              <span className="text-brand mr-1.5">{l.marker}</span>{l.text}
            </p>
          );
        }
        return <p key={i} className={i && lines[i - 1].kind !== 'para' ? 'pt-1.5' : ''}>{l.text}</p>;
      })}
    </div>
  );
}
