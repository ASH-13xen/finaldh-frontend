// Text a student selects on a page and saves to My Notes is copied straight off the screen, so a
// list comes out with each bullet symbol on its own line and a blank line before its text:
//   "•\n\nDefinition: …\n\n◦\n\nBrand recognition …"
// cleanQuote puts each marker back in front of its text and drops the empty lines.

const MARKER_ONLY = /^([•◦▪·●○■□➢➔►▸‣\-–—*]|\d{1,2}[.)]|[a-z][.)]|[ivx]{1,4}[.)])$/i;

export function cleanQuote(text) {
  if (!text) return '';
  const out = [];
  let pending = '';
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (MARKER_ONLY.test(line)) { pending = pending ? `${pending} ${line}` : line; continue; }
    out.push(pending ? `${pending} ${line}` : line);
    pending = '';
  }
  return out.join('\n');
}

// One cleaned line → { kind, depth, marker, text } for display.
const SUB = /^[◦○➢▸‣□]\s+/;
const BULLET = /^[•▪·●■➔►\-–—*]\s+/;
const NUMBERED = /^(\d{1,2}[.)]|[a-z][.)]|[ivx]{1,4}[.)])\s+/i;
export function quoteLines(text) {
  return cleanQuote(text).split('\n').filter(Boolean).map((line) => {
    let m = line.match(SUB);
    if (m) return { kind: 'bullet', depth: 1, text: line.slice(m[0].length) };
    m = line.match(BULLET);
    if (m) return { kind: 'bullet', depth: 0, text: line.slice(m[0].length) };
    m = line.match(NUMBERED);
    if (m) return { kind: 'numbered', depth: 0, marker: m[1], text: line.slice(m[0].length) };
    return { kind: 'para', depth: 0, text: line };
  });
}
