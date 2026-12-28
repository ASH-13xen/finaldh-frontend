// Turns the plain lines of a question (as they come from the Word files) back into the usual UPSC
// shapes, and splits the bulleted explanation into its parts. Used by components/mcq/QuestionBody.

export const FORMAT_LABELS = {
  map: 'Map based',
  assertion: 'Assertion–Reason',
  match: 'Match / pairs',
  sequence: 'Arrange in order',
  statements: 'Statement based',
  direct: 'Direct question'
};

const NUMBERED = /^\s*(\d{1,2})[.)]\s+(.*)$/;
const LETTERED = /^\s*([A-H])[.)]\s+(.*)$/;
const LIST_HEAD = /^\s*List\s*[-–]?\s*(I{1,2}|1|2)\b\s*(.*)$/i;
const PAIR_SPLIT = /\s+[-–:]\s+|\s*:\s+/;
const MAP_NOTE = /^\(?\s*see the map below\.?\s*\)?$/i;

function splitPair(text) {
  const m = text.split(PAIR_SPLIT);
  if (m.length !== 2 || !m[0].trim() || !m[1].trim()) return null;
  return [m[0].trim(), m[1].trim()];
}

// Turns the stem into blocks: { kind: 'text' | 'list' | 'pairs' | 'lists' | 'ar' | 'label' | 'images' }
export function stemBlocks(text = '', format = '') {
  const raw = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  // Assertion and Reason are sometimes on one line.
  const lines = [];
  raw.forEach((l) => {
    const i = l.search(/\bReason\s*\(R\)\s*:/i);
    if (i > 0 && /Assertion\s*\(A\)/i.test(l)) { lines.push(l.slice(0, i).trim(), l.slice(i).trim()); } else lines.push(l);
  });

  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (MAP_NOTE.test(line)) { blocks.push({ kind: 'images' }); i += 1; continue; }
    if (/^codes?\s*:?$/i.test(line)) { blocks.push({ kind: 'label', text: 'Code' }); i += 1; continue; }

    const a = line.match(/^Assertion\s*\(A\)\s*:\s*(.*)$/i);
    const r = line.match(/^Reason\s*\(R\)\s*:\s*(.*)$/i);
    const st = line.match(/^Statement[-\s]*\(?(I{1,2}|1|2)\)?\s*:\s*(.*)$/i); // the newer "Statement-I / Statement-II" form
    if (a || r || st) {
      const last = blocks[blocks.length - 1];
      const roman = st && /^(II|2)$/i.test(st[1]) ? 'II' : 'I';
      const item = st ? { tag: roman, title: `Statement ${roman}`, text: st[2] } : { tag: a ? 'A' : 'R', title: a ? 'Assertion' : 'Reason', text: (a || r)[1] };
      if (last?.kind === 'ar') last.items.push(item); else blocks.push({ kind: 'ar', items: [item] });
      i += 1; continue;
    }

    // List I / List II, each followed by A./B. or 1./2. items
    const head = line.match(LIST_HEAD);
    if (head) {
      const which = /^(II|2)$/i.test(head[1]) ? 'II' : 'I';
      const caption = head[2].replace(/^[\s:–-]+/, '').replace(/^\((.*)\)$/, '$1').trim();
      const items = [];
      i += 1;
      while (i < lines.length && (LETTERED.test(lines[i]) || NUMBERED.test(lines[i]))) {
        const m = lines[i].match(LETTERED) || lines[i].match(NUMBERED);
        items.push({ key: m[1], text: m[2] });
        i += 1;
      }
      const last = blocks[blocks.length - 1];
      const list = { which, caption, items };
      if (last?.kind === 'lists' && which === 'II' && !last.lists.some((l) => l.which === 'II')) last.lists.push(list);
      else blocks.push({ kind: 'lists', lists: [list] });
      continue;
    }

    if (NUMBERED.test(line)) {
      const items = [];
      while (i < lines.length && NUMBERED.test(lines[i])) {
        const m = lines[i].match(NUMBERED);
        items.push({ key: m[1], text: m[2] });
        i += 1;
      }
      // "Consider the following pairs:  River - Flow into  /  1. Mekong - Andaman Sea" → a small table
      const pairs = items.map((it) => splitPair(it.text));
      const pairQuestion = format === 'match' || blocks.some((b) => b.kind === 'text' && /\bpairs?\b|\bmatched\b/i.test(b.text));
      if (pairQuestion && items.length >= 2 && pairs.every(Boolean)) {
        const prev = blocks[blocks.length - 1];
        let header = null;
        if (prev?.kind === 'text' && !/[?.:]$/.test(prev.text)) {
          const h = splitPair(prev.text);
          if (h) { header = h; blocks.pop(); }
        }
        blocks.push({ kind: 'pairs', header, rows: items.map((it, k) => [it.key, ...pairs[k]]) });
      } else {
        blocks.push({ kind: 'list', items });
      }
      continue;
    }

    // "Consider the following statements:" followed by lines that lost their numbers in the source:
    // number them, since the options say "1 only", "Both 1 and 2".
    if (/following\s+(statements|pairs|events|items)\s*:?\s*$/i.test(line)) {
      blocks.push({ kind: 'text', text: line });
      i += 1;
      const items = [];
      while (i < lines.length && !NUMBERED.test(lines[i]) && !/\?\s*$/.test(lines[i]) && !/^(which|select|how many|choose|code|answer)\b/i.test(lines[i]) && !MAP_NOTE.test(lines[i])) {
        items.push({ key: String(items.length + 1), text: lines[i] });
        i += 1;
      }
      if (items.length >= 2) blocks.push({ kind: 'list', items });
      else items.forEach((it) => blocks.push({ kind: 'text', text: it.text }));
      continue;
    }

    blocks.push({ kind: 'text', text: line });
    i += 1;
  }
  return blocks;
}


export function explanationParts(text = '') {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const bulleted = lines.filter((l) => /^[•●▪-]\s*/.test(l)).length >= Math.max(2, lines.length / 2);
  if (!bulleted) return { plain: String(text).trim() };
  const parts = { background: [], reasoning: [], facts: [], tip: [], check: [] };
  lines.forEach((l) => {
    const s = l.replace(/^[•●▪-]\s*/, '');
    if (/^Background\s*:/i.test(s)) parts.background.push(s.replace(/^Background\s*:\s*/i, ''));
    else if (/^Exam tip\s*:/i.test(s)) parts.tip.push(s.replace(/^Exam tip\s*:\s*/i, ''));
    else if (/^Key check\s*:/i.test(s)) parts.check.push(s.replace(/^Key check\s*:\s*/i, ''));
    else if (/\b(options?|statements?|pairs?|assertion|reason|the order|code)\b.*\b(correct|wrong|right|true|false|fails?|holds?|fits?|match(es|ed)?)\b|\(?[a-d]\)? is (right|correct|wrong)/i.test(s)) parts.reasoning.push(s);
    else parts.facts.push(s);
  });
  // Nothing read as option-by-option reasoning: the plain lines are the reasoning.
  if (!parts.reasoning.length) { parts.reasoning = parts.facts; parts.facts = []; }
  return parts;
}

