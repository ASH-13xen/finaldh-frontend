// Renders an Economy Master File topic body (blocks of styled spans, see EconomyTopic model)
// keeping the PDF's own emphasis: bold key terms, green/cyan highlights, ✅ / ❌ marks.
// `plain` drops the highlights for students who find them noisy.
// `images` are the PDF's diagrams ({ key, w, h, at }): each is shown where it sat in the PDF —
// after `at` body blocks — and opens full screen on tap.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ArrowUp, ArrowDown, Maximize2, X, ImageOff } from 'lucide-react';
import { fixText, tidyBlocks } from '../../lib/economyText';
import { fetchTopicImage } from '../../lib/economyApi';

// One diagram. Fetched only when it scrolls near the screen (the list can hold hundreds of
// topics); its box keeps the image's shape while loading, so the page doesn't jump.
function TopicImage({ img }) {
  const ref = useRef(null);
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let objectUrl = null;
    let alive = true;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      fetchTopicImage(img.key)
        .then((u) => { objectUrl = u; if (alive) setUrl(u); else URL.revokeObjectURL(u); })
        .catch(() => alive && setFailed(true));
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => { alive = false; io.disconnect(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [img.key]);

  useEffect(() => {
    if (!zoom) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setZoom(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  const ratio = img.w && img.h ? `${img.w} / ${img.h}` : '4 / 3';
  // half-column diagrams are ~256pt wide in the PDF: show them about twice that, never wider than the text
  const maxW = img.w ? `min(100%, ${Math.round(img.w * 2.2)}px)` : '100%';
  return (
    <figure ref={ref} className="my-4" style={{ maxWidth: maxW }}>
      <button
        type="button"
        onClick={() => url && setZoom(true)}
        disabled={!url}
        className="group relative block w-full overflow-hidden rounded-xl border border-border-default bg-white shadow-sm cursor-zoom-in disabled:cursor-default"
        style={{ aspectRatio: ratio }}
        aria-label="Open the diagram full screen"
      >
        {url && <img src={url} alt="Diagram from the Master File" className="absolute inset-0 size-full object-contain" />}
        {!url && !failed && <span className="absolute inset-0 animate-pulse bg-sunken" />}
        {failed && <span className="absolute inset-0 grid place-items-center text-text-tertiary bg-sunken"><ImageOff className="size-6" /></span>}
        {url && (
          <span className="absolute right-2 bottom-2 grid size-9 place-items-center rounded-lg bg-black/55 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <Maximize2 className="size-4" />
          </span>
        )}
      </button>
      {zoom && url && createPortal(
        <div className="fixed inset-0 z-[90] bg-black/85 flex items-center justify-center p-3 sm:p-8" onClick={() => setZoom(false)} role="dialog" aria-modal="true" aria-label="Diagram">
          <button type="button" onClick={() => setZoom(false)} className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer" aria-label="Close">
            <X className="size-6" />
          </button>
          <img src={url} alt="Diagram from the Master File" className="max-h-full max-w-full rounded-lg bg-white object-contain" onClick={(e) => e.stopPropagation()} />
        </div>,
        document.body,
      )}
    </figure>
  );
}

// Body blocks with the diagrams put in at their place (`at` = blocks before the image).
const withImages = (blocks, images) => {
  if (!images?.length) return blocks;
  const out = [];
  const byAt = [...images].sort((a, b) => a.at - b.at);
  let k = 0;
  blocks.forEach((b, i) => {
    while (k < byAt.length && byAt[k].at <= i) out.push({ img: byAt[k++] });
    out.push(b);
  });
  while (k < byAt.length) out.push({ img: byAt[k++] });
  return out;
};

// The PDF's highlights as a highlighter pen in the PYQ & TDH Research family (emerald / teal /
// amber): colour fills only the lower part of the line, so the text stays crisp and calm.
const HL_BASE = 'bg-transparent text-inherit box-decoration-clone px-[1px] rounded-[2px]';
const HL_CLASS = {
  g: `${HL_BASE} bg-[linear-gradient(transparent_45%,rgb(167_243_208/0.75)_45%)] dark:bg-[linear-gradient(transparent_45%,rgb(16_185_129/0.25)_45%)]`,
  c: `${HL_BASE} bg-[linear-gradient(transparent_45%,rgb(153_246_228/0.6)_45%)] dark:bg-[linear-gradient(transparent_45%,rgb(20_184_166/0.25)_45%)]`,
  y: `${HL_BASE} bg-[linear-gradient(transparent_45%,rgb(253_230_138/0.75)_45%)] dark:bg-[linear-gradient(transparent_45%,rgb(245_158_11/0.25)_45%)]`,
};
// Bold terms that carry a figure (35°C, 45ZA, ₹5 lakh, 2025) get the TDH "fact" mark, so numbers
// stand out while revising.
const HAS_FIGURE = /\d/;
const FACT = 'rounded-[3px] bg-emerald-100/70 px-[3px] py-px font-semibold text-emerald-950 box-decoration-clone dark:bg-emerald-900/40 dark:text-emerald-100';

// Arrows carry the logic of most points ("Repo ↑ → credit ↓"): show them clearly, with ↑ / ↓ in
// colour. The notes also write arrows as "--" or "->".
const ARROW_RE = /\s*(?:-->|->|--|→|➔)\s*|([↑↓])/g;
function withArrows(text, keyBase) {
  if (!/(-->|->|--|→|➔|↑|↓)/.test(text)) return text;
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(ARROW_RE)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const k = `${keyBase}-${m.index}`;
    if (m[1] === '↑') parts.push(<ArrowUp key={k} aria-label="up" strokeWidth={2.75} className="inline size-[0.95em] align-[-0.12em] text-emerald-600 dark:text-emerald-400" />);
    else if (m[1] === '↓') parts.push(<ArrowDown key={k} aria-label="down" strokeWidth={2.75} className="inline size-[0.95em] align-[-0.12em] text-rose-600 dark:text-rose-400" />);
    else parts.push(<ArrowRight key={k} aria-label="leads to" strokeWidth={2.5} className="inline size-[1em] mx-1.5 align-[-0.15em] text-teal-600 dark:text-teal-400" />);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}



// The PDF import sometimes cuts a highlight mid-word ("same directi|on", "long-|term").
// Grow every highlight to whole words by moving the cut-off letters into it.
const WORD_END = /[\p{L}\p{N}'’-]+$/u;
const WORD_START = /^[\p{L}\p{N}'’]+/u;
function snapHighlights(spans) {
  const out = spans.map((s) => ({ ...s, t: fixText(s.t) }));
  for (let i = 0; i < out.length - 1; i++) {
    const a = out[i];
    const b = out[i + 1];
    if (a.m || b.m || !a.t || !b.t || !a.hl === !b.hl) continue;
    if (!/[\p{L}\p{N}'’-]$/u.test(a.t) || !/^[\p{L}\p{N}'’]/u.test(b.t)) continue;
    if (a.hl) {
      const piece = b.t.match(WORD_START)[0];        // highlight ends mid-word: pull the rest of the word in
      a.t += piece;
      b.t = b.t.slice(piece.length);
    } else {
      const piece = a.t.match(WORD_END)[0];          // highlight starts mid-word: pull its beginning in
      a.t = a.t.slice(0, -piece.length);
      b.t = piece + b.t;
    }
  }
  return out.filter((s) => s.m || s.t);
}

export function Spans({ spans, plain = false }) {
  return (plain ? spans.map((s) => ({ ...s, t: fixText(s.t) })) : snapHighlights(spans)).map((s, i) => {
    if (s.m === 'ok') {
      return (
        <span key={i} title="Correct" className="inline-flex items-center justify-center w-4 h-4 mx-0.5 rounded-[4px] bg-emerald-500 text-white text-[10px] font-black align-[-2px]">✓</span>
      );
    }
    if (s.m === 'no') {
      return (
        <span key={i} title="Incorrect" className="inline-flex items-center justify-center w-4 h-4 mx-0.5 rounded-[4px] bg-red-500 text-white text-[10px] font-black align-[-2px]">✕</span>
      );
    }
    // Keep spaces outside the highlight so it hugs the words.
    const [, lead, core, trail] = s.t.match(/^(\s*)([\s\S]*?)(\s*)$/);
    let node = withArrows(core, i);
    if (s.label) {
      const kind = /^(e\.?g\.?|examples?)$/i.test(s.label) ? 'text-amber-800 dark:text-amber-300'
        : 'text-teal-800 dark:text-teal-300';
      return <strong key={i} className={`font-semibold ${kind}`}>{s.t}</strong>;
    }
    if (s.b && !s.hl && !plain && HAS_FIGURE.test(core)) node = <mark className={FACT}>{node}</mark>;
    else if (s.b) node = <strong className="font-semibold text-text-primary">{node}</strong>;
    if (s.hl && !plain) node = <mark className={`${HL_CLASS[s.hl]} ${s.b ? 'font-semibold' : ''}`}>{node}</mark>;
    return <span key={i}>{lead}{node}{trail}</span>;
  });
}

// "Definition: …", "Example: …" — show the lead-in as a label. Also fix bold runs that swallowed
// the first letter after the colon ("Demographic performance: A" + "ssesses").
function withLabel(spans) {
  const out = spans.map((x) => ({ ...x }));
  for (let i = 0; i < out.length - 1; i++) {
    const m = out[i].b && !out[i + 1].b && out[i].t?.match(/^(.*:\s)(\p{L})$/u);
    if (m && out[i + 1].t && /^\p{Ll}/u.test(out[i + 1].t)) { out[i].t = m[1]; out[i + 1].t = m[2] + out[i + 1].t; }
  }
  const first = out[0];
  if (first?.b && !first.m) {
    const lm = first.t?.match(/^\s*([^:]{2,40}):\s*$/);
    if (lm) out[0] = { ...first, label: lm[1] };
    return out;
  }
  if (!first || first.m || first.hl) return out;
  // A line that is only a lead-in ("Examples:", "Composition:") reads as a label too.
  if (out.length === 1 && /^[^:]{2,40}:\s*$/.test(first.t)) return [{ ...first, b: true, label: first.t.trim().slice(0, -1) }];
  const m = first.t.match(/^([^:.]{2,40}?):(\s+)/);
  if (!m || /\d$/.test(m[1])) return out;
  return [{ t: `${m[1]}:`, b: true, label: m[1] }, { t: ' ' + first.t.slice(m[0].length) }, ...out.slice(1)];
}

// Distinct bold terms of a topic, for the "Quick revision" strip (as in TDH Research).
function keyTerms(blocks = [], limit = 8) {
  const seen = new Map();
  for (const b of blocks) {
    for (const sp of b.spans || []) {
      if (!sp.b || sp.m || /:\s*$/.test(sp.t || '')) continue;      // "Context:" style labels aren't terms
      const t = fixText(sp.t || '').replace(/[\s:;,.(–-]+$/u, '').replace(/^[\s(•●➢➔-]+/u, '').trim();
      const k = t.toLowerCase();
      if (t.length < 3 || t.length > 40 || /^[\d\s.,%₹°+-]*$/.test(t) || seen.has(k)) continue;
      seen.set(k, t);
    }
  }
  return [...seen.values()].slice(0, limit);
}

export function KeyTerms({ blocks }) {
  const terms = keyTerms(blocks);
  if (terms.length < 3) return null;
  return (
    <div className="mt-5 rounded-xl border border-teal-900/10 bg-teal-50/40 px-4 py-3.5 sm:px-5 dark:border-teal-300/10 dark:bg-teal-950/20">
      <p className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-teal-800 dark:text-teal-300">Quick revision · key terms</p>
      <ul className="flex flex-wrap gap-1.5 text-[13.5px]">
        {terms.map((t) => (
          <li key={t} className="rounded-full bg-surface px-3 py-1 font-medium text-teal-900 ring-1 ring-teal-700/15 dark:text-teal-100 dark:ring-teal-300/15">{t}</li>
        ))}
      </ul>
    </div>
  );
}

const INDENT = 1.5;           // em per outline level
const DOT = [
  'size-[5px] rounded-full bg-current',
  'size-[7px] rounded-full border-[1.5px] border-current',
  'size-[5px] rounded-[1px] bg-current',
  'size-[5px] rounded-full bg-current opacity-60',
];

export default function TopicBody({ blocks = [], images = [], title = '', plain = false, className = '', onOpenPage }) {
  if (!blocks.length && !images.length) {
    return <p className={`text-sm text-text-tertiary italic ${className}`}>This topic is a table or chart in the PDF. Open the original page to see it.</p>;
  }
  const items = tidyBlocks(withImages(blocks, images), title);
  return (
    <div className={`text-[length:var(--em-fs,17px)] leading-[1.75] [font-family:var(--em-font,inherit)] text-text-primary/85 ${className}`}>
      {items.map((b, i) => {
        if (b.img) return <TopicImage key={`img-${b.img.key}-${i}`} img={b.img} />;
        if (b.table) {
          return (
            <div key={i} className="my-4 rounded-xl border border-teal-900/10 bg-surface overflow-hidden dark:border-teal-300/10">
              <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-teal-900/10 bg-teal-50/60 dark:border-teal-300/10 dark:bg-teal-950/30">
                <span className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-teal-800 dark:text-teal-300">Table in the PDF</span>
                {onOpenPage && (
                  <button type="button" onClick={onOpenPage} className="text-[13px] font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300">See the table →</button>
                )}
              </div>
              <div className="text-[0.92em] leading-relaxed divide-y divide-border-default/70">
                {b.rows.map((r, k) => <p key={k} className={`px-4 py-1.5 ${k === 0 ? 'font-semibold text-text-primary' : ''}`}><Spans spans={r.spans} plain={plain} /></p>)}
              </div>
            </div>
          );
        }
        if (b.heading) {
          return (
            <p key={i} className="pt-4 pb-1 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-teal-800 [font-family:inherit] dark:text-teal-300">
              <Spans spans={b.spans} plain />
            </p>
          );
        }
        const d = b.depth || 0;
        const pad = { paddingLeft: `${d * INDENT}em` };
        const gap = i > 0 && d === 0 ? ((items[i - 1].depth || items[i - 1].table) ? 'mt-3.5' : 'mt-1.5') : '';
        if (!b.glyph) return <p key={i} className={`py-[3px] ${gap}`} style={pad}><Spans spans={b.spans} plain={plain} /></p>;
        return (
          <div key={i} className={`relative flex gap-3 py-[3px] ${gap} ${d === 0 ? 'text-text-primary/90' : 'text-text-primary/75'}`} style={pad}>
            {/* outline guides: one thin line under each parent's bullet, so sub-points read as a group */}
            {Array.from({ length: d }, (_, k) => (
              <span key={k} aria-hidden="true" className="absolute inset-y-0 w-px bg-teal-700/15 dark:bg-teal-300/15" style={{ left: `calc(${k * INDENT}em + 0.25rem - 0.5px)` }} />
            ))}
            <span aria-hidden="true" className={`flex h-[1.75em] w-2 flex-shrink-0 items-center justify-center ${d === 0 ? 'text-teal-600/80 dark:text-teal-400' : 'text-teal-700/45 dark:text-teal-300/50'}`}>
              <span className={DOT[Math.min(d, 3)]} />
            </span>
            <p className="min-w-0 flex-1"><Spans spans={withLabel(b.spans)} plain={plain} /></p>
          </div>
        );
      })}
    </div>
  );
}
