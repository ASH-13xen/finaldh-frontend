// Display-time clean-up of Economy Master File text imported from the PDF.

// The source PDF's font stores some letter pairs as one ligature glyph, and the text import
// turned those into the wrong letters ("shiŌ" for shift, "maƩer" for matter). Put the real
// letters back at display time; the stored text is left alone.
const LIGATURES = { 'Ʃ': 'tt', 'Ō': 'ft', 'ƞ': 'tf', 'ƫ': 'tti' };
const LIGATURE_RE = /[ƩŌƞƫ]/g;
export const fixText = (t) => (t ? t.replace(LIGATURE_RE, (c) => LIGATURES[c]) : t);

// ---------------------------------------------------------------------------- tidy-up
// The PDF import keeps each line's indent from its x-position, which is noisy: sub-points jump
// two levels, a parent sits deeper than its child, wrapped sentences become a new bullet, and
// table rows come out as loose lines. Tidy that at display time; the stored notes are untouched.

// Forum / Part B notes use one bullet glyph per level — trust it over the measured indent.
const GLYPH_DEPTH = { '●': 0, '➢': 1, '❖': 1, '➔': 2 };
// Junk the emoji import left in front of ✓ / ✕ marks.
const JUNK_RE = /[\uE000-\uF8FF\u8186]/g;
const textOf = (spans) => spans.map((x) => x.t || '').join('');
const cleanSpans = (spans) => spans
  .map((x) => (x.t ? { ...x, t: x.t.replace(JUNK_RE, '') } : x))
  .filter((x) => x.m || x.t);

// The PDF's running page header, picked up mid-topic.
const PAGE_HEADER = /^\s*ECONOMY\s*-\s*/;

// A topic whose title wrapped onto two lines in the PDF has the second line stored as the first
// "heading" block. Put it back on the title.
const UNFINISHED_TITLE = /([-–(/,&]|\b(and|or|of|for|at|the|to|in|on|with|vs\.?))$/i;
const titleTail = (t) => {
  const b = t.blocks?.[0];
  if (!b?.heading) return '';
  const x = textOf(b.spans).trim();
  const title = (t.title || '').trim();
  if (!x || PAGE_HEADER.test(x)) return '';
  const openParens = (title.match(/\(/g) || []).length - (title.match(/\)/g) || []).length;
  const continues = UNFINISHED_TITLE.test(title) || openParens > 0 || /^[(a-z]/.test(x);
  return continues ? x : '';
};
export function topicTitle(t) {
  const tail = titleTail(t);
  const title = (t.title || '').trim();
  if (!tail) return fixText(title);
  return fixText(/[-–(/]$/.test(title) ? `${title}${tail}` : `${title} ${tail}`);
}

export function tidyBlocks(blocks, title = '') {
  const out = [];
  let prevDepth = -1;
  let loose = [];                     // run of lines with no bullet
  const flushLoose = () => {
    if (!loose.length) return;
    if (loose.length >= 3) out.push({ table: true, rows: loose });
    else {
      for (const b of loose) {
        const prev = out[out.length - 1];
        // A lone unbulleted line right after a bullet is the rest of that bullet.
        if (prev && !prev.heading && !prev.table && prev.glyph) prev.spans = [...prev.spans, { t: ' ' }, ...b.spans];
        else out.push({ ...b, depth: 0 });
      }
    }
    loose = [];
  };

  blocks.forEach((raw, idx) => {
    // a diagram from the PDF (TopicBody puts these in at their place): passes through as is
    if (raw.img) { flushLoose(); out.push(raw); return; }
    // Word-file subjects: consecutive lines of one coloured box, or rows of one real table, become
    // one item. A header row starts a new table.
    if (raw.cells?.length || raw.box) {
      flushLoose();
      prevDepth = -1;
      const prev = out[out.length - 1];
      if (raw.cells?.length) {
        if (prev?.grid && !raw.heading) prev.grid.push(raw); else out.push({ grid: [raw] });
      } else if (prev?.box === raw.box && raw.box !== 'caption') prev.lines.push(raw);
      else out.push({ box: raw.box, lines: [raw] });
      return;
    }
    let spans = cleanSpans(raw.spans || []);
    // Drop the running page header; keep any text that follows it on the same line.
    if (spans[0]?.t && PAGE_HEADER.test(spans[0].t)) {
      spans = [{ ...spans[0], t: spans[0].t.replace(PAGE_HEADER, '') }, ...spans.slice(1)].filter((x) => x.m || x.t);
    }
    if (!spans.length) return;
    // Almost every "heading" the import found is really a title tail, a table cell or a wrapped
    // line, not a heading: the first one is shown in the title, the rest as plain lines.
    if (raw.heading && idx === 0 && titleTail({ blocks, title })) return;
    const b = { ...raw, heading: false, spans };
    if (!b.glyph) { loose.push(b); return; }
    flushLoose();

    let depth = GLYPH_DEPTH[b.glyph] ?? (b.level || 0);
    depth = Math.max(0, Math.min(depth, prevDepth + 1));

    const prev = out[out.length - 1];
    if (prev && prev.glyph && !prev.heading) {
      const pt = textOf(prev.spans).trimEnd();
      const ct = textOf(spans).trimStart();
      const wrapped = depth === prev.depth && pt.length >= 45 && !/[.:;!?),]$/.test(pt) && /^[a-z(]/.test(ct);
      const markAfterComma = /,$/.test(pt) && spans[0].m;
      if (wrapped || markAfterComma) {
        prev.spans = [...prev.spans, { t: ' ' }, ...spans];
        return;
      }
    }
    out.push({ ...b, depth });
    prevDepth = depth;
  });
  flushLoose();
  return out;
}
