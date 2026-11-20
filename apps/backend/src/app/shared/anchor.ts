/**
 * Locate an EVWRIT text_selection in the current text and cut out its context.
 *
 * Storage conventions (verified on the test dump):
 * - text.text: lines separated by \x0B (vertical tab); each line starts with a line label "N." (e.g. "17.").
 * - selection_start / selection_end: 1-based on text.text, end exclusive; offsets COUNT the "N." prefixes.
 * - text_selection.text: the selected characters, but multi-line selections have the "N." prefixes removed.
 * - handshift selections have text = '' and span (nearly) the whole text.
 *
 * Offsets drift when a text is re-edited after annotation, so we classify each selection:
 * - exact:      stored offsets reproduce the stored string (with or without line prefixes)
 * - approximate: stored offsets kept; the text there differs slightly from the stored string (editorial
 *                normalisation: '-ca.?-' vs '-___?-', underdots vs spaces, prefix dots) — similarity >= 0.75
 * - relocated:  stored string found elsewhere (nearest occurrence to the stored lines/offset)
 * - lineRange:  no string to match (handshift / empty); shown by its line range
 * - unanchored: string not found; shown by its stored line range without highlight
 */

export type AnchorStatus = 'exact' | 'approximate' | 'relocated' | 'lineRange' | 'unanchored';

export interface SelectionLike {
  text: string | null;
  selectionStart: number | null;
  selectionEnd: number | null;
  lineNumberStart?: number | null;
  lineNumberEnd?: number | null;
}

export interface TextLine {
  /** 0-based index in the text */
  index: number;
  /** printed line label without the dot ("17", "17a", "v"), or null */
  label: string | null;
  /** line content without the "N." prefix */
  content: string;
  /** offset (0-based, in text.text) of the first content character */
  contentStart: number;
  /** offset (0-based) of the first character of the raw line (incl. prefix) */
  rawStart: number;
  /** offset (0-based) one past the last character of the raw line */
  rawEnd: number;
}

export interface ContextLine {
  index: number;
  label: string | null;
  content: string;
  /** highlighted range within `content` [from, to), when the span touches this line */
  highlight?: [number, number];
  role: 'before' | 'span' | 'after';
}

export interface AnchorResult {
  status: AnchorStatus;
  /** 0-based [start, end) in text.text of the located span (null for lineRange/unanchored) */
  start: number | null;
  end: number | null;
  /** the text actually found at the located span */
  found: string | null;
  lines: ContextLine[];
}

const LINE_SEP = '\x0B';
// "17.", "17a.", "1   1." (column + line), optional space after the dot
const PREFIX = /^\s*(?:\d+\s+)?(\d+[a-z]?)\.\s?/i;

export const splitLines = (text: string): TextLine[] => {
  const out: TextLine[] = [];
  let pos = 0;
  text.split(LINE_SEP).forEach((raw, index) => {
    const m = PREFIX.exec(raw);
    const plen = m ? m[0].length : 0;
    out.push({ index, label: m ? m[1] : null, content: raw.slice(plen), contentStart: pos + plen, rawStart: pos, rawEnd: pos + raw.length });
    pos += raw.length + 1;
  });
  return out;
};

/** text.text without line prefixes (separators kept) + map from stripped index to original index. */
const stripped = (lines: TextLine[]): { s: string; map: number[] } => {
  let s = '';
  const map: number[] = [];
  lines.forEach((l, i) => {
    for (let k = 0; k < l.content.length; k++) { s += l.content[k]; map.push(l.contentStart + k); }
    if (i < lines.length - 1) { s += LINE_SEP; map.push(l.rawEnd); }
  });
  map.push(lines.length ? lines[lines.length - 1].rawEnd : 0);
  return { s, map };
};

/** Same span with the "N." prefixes of the lines it crosses removed. */
const withoutPrefixes = (text: string, lines: TextLine[], start: number, end: number): string => {
  let out = '';
  for (let i = start; i < end; i++) {
    const l = lines.find((x) => i >= x.rawStart && i < x.contentStart);
    if (l && i !== start) continue; // skip prefix chars of later lines
    out += text[i];
  }
  return out;
};

/** 1 - normalised Levenshtein distance (separators ignored). */
export const similarity = (a: string, b: string): number => {
  const x = a.split(LINE_SEP).join('');
  const y = b.split(LINE_SEP).join('');
  if (!x.length && !y.length) return 1;
  if (Math.abs(x.length - y.length) > Math.max(x.length, y.length) * 0.5) return 0;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[y.length] / Math.max(x.length, y.length);
};

const lineOf = (lines: TextLine[], offset: number): number => {
  for (const l of lines) if (offset <= l.rawEnd) return l.index;
  return lines.length - 1;
};

const lineByLabel = (lines: TextLine[], n: number | null | undefined): number | null => {
  if (n == null) return null;
  const i = lines.findIndex((l) => l.label === String(n));
  return i >= 0 ? i : null;
};

const context = (lines: TextLine[], from: number, to: number, start: number | null, end: number | null): ContextLine[] => {
  const out: ContextLine[] = [];
  const lo = Math.max(0, from - 1);
  const hi = Math.min(lines.length - 1, to + 1);
  for (let i = lo; i <= hi; i++) {
    const l = lines[i];
    const role: ContextLine['role'] = i < from ? 'before' : i > to ? 'after' : 'span';
    const c: ContextLine = { index: l.index, label: l.label, content: l.content, role };
    if (role === 'span' && start != null && end != null) {
      const a = Math.max(start, l.contentStart) - l.contentStart;
      const b = Math.min(end, l.rawEnd) - l.contentStart;
      if (b > a) c.highlight = [Math.max(0, a), Math.min(l.content.length, b)];
    }
    out.push(c);
  }
  return out;
};

export const locate = (text: string, sel: SelectionLike): AnchorResult => {
  const lines = splitLines(text ?? '');
  const want = sel.text ?? '';
  const ls = lineByLabel(lines, sel.lineNumberStart);
  const le = lineByLabel(lines, sel.lineNumberEnd) ?? ls;

  // no string: handshift / empty selection → by line range (or whole text)
  if (!want.trim()) {
    const from = ls ?? 0;
    const to = le ?? lines.length - 1;
    return { status: 'lineRange', start: null, end: null, found: null, lines: context(lines, from, Math.max(from, to), null, null) };
  }

  // exact: stored offsets (1-based, end exclusive)
  if (sel.selectionStart != null && sel.selectionEnd != null && sel.selectionEnd > sel.selectionStart) {
    const s0 = sel.selectionStart - 1;
    const e0 = sel.selectionEnd - 1;
    const raw = text.slice(s0, e0);
    if (raw === want || withoutPrefixes(text, lines, s0, e0) === want) {
      return { status: 'exact', start: s0, end: e0, found: raw, lines: context(lines, lineOf(lines, s0), lineOf(lines, Math.max(s0, e0 - 1)), s0, e0) };
    }
  }

  // small shift: the exact string sits a few characters from the stored offset → relocated there
  if (sel.selectionStart != null) {
    const s0 = sel.selectionStart - 1;
    for (let d = 1; d <= 5; d++) {
      for (const st of [s0 - d, s0 + d]) {
        if (st >= 0 && text.slice(st, st + want.length) === want) {
          return { status: 'relocated', start: st, end: st + want.length, found: want, lines: context(lines, lineOf(lines, st), lineOf(lines, st + want.length - 1), st, st + want.length) };
        }
      }
    }
  }

  // approximate: the stored window holds a slightly different (normalised) reading
  if (sel.selectionStart != null) {
    const s0 = sel.selectionStart - 1;
    const windows = [sel.selectionEnd != null ? sel.selectionEnd - 1 : null, s0 + want.length].filter((e): e is number => e != null && e > s0);
    for (const e0 of windows) {
      const raw = text.slice(s0, e0);
      if (raw === want || similarity(raw, want) >= 0.75 || similarity(withoutPrefixes(text, lines, s0, e0), want) >= 0.75) {
        return { status: raw === want ? 'exact' : 'approximate', start: s0, end: e0, found: raw, lines: context(lines, lineOf(lines, s0), lineOf(lines, Math.max(s0, e0 - 1)), s0, e0) };
      }
    }
  }

  // relocated: search the prefix-stripped text and the raw text; pick the occurrence closest to the stored position
  const anchorLine = ls ?? (sel.selectionStart != null ? lineOf(lines, sel.selectionStart - 1) : 0);
  const anchorOff = sel.selectionStart != null ? sel.selectionStart - 1 : lines[anchorLine]?.contentStart ?? 0;
  const { s, map } = stripped(lines);
  const cands: Array<[number, number]> = [];
  for (let i = s.indexOf(want); i >= 0; i = s.indexOf(want, i + 1)) cands.push([map[i], map[i + want.length - 1] + 1]);
  for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + 1)) cands.push([i, i + want.length]);
  // words split over lines are often stored without the separator and the next line's prefix
  if (!cands.length) {
    let joined = '';
    const jmap: number[] = [];
    for (let k = 0; k < s.length; k++) if (s[k] !== LINE_SEP) { joined += s[k]; jmap.push(map[k]); }
    for (let i = joined.indexOf(want); i >= 0; i = joined.indexOf(want, i + 1)) cands.push([jmap[i], jmap[i + want.length - 1] + 1]);
  }
  if (cands.length) {
    const score = ([a]: [number, number]) => Math.abs(lineOf(lines, a) - anchorLine) * 100000 + Math.abs(a - anchorOff);
    const [start, end] = cands.reduce((a, b) => (score(b) < score(a) ? b : a));
    return { status: 'relocated', start, end, found: text.slice(start, end), lines: context(lines, lineOf(lines, start), lineOf(lines, end - 1), start, end) };
  }

  // unanchored: show the stored lines without highlight
  const from = ls ?? (sel.selectionStart != null ? lineOf(lines, sel.selectionStart - 1) : 0);
  const to = le ?? from;
  return { status: 'unanchored', start: null, end: null, found: null, lines: context(lines, from, Math.max(from, to), null, null) };
};
