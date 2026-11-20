// Run: docker compose -f compose.dev.yml run --rm node npx tsx --test apps/backend/src/app/shared/anchor.spec.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locate, splitLines } from './anchor';

const V = '\x0B';
// synthetic text in the EVWRIT format: "N." prefixes, \x0B separators
const TEXT = ['1.alpha beta', '2.gamma delta-', '3.[ep]silon zeta', '4.eta theta', '5.iota kappa'].join(V);
// 1-based, end-exclusive offsets of a substring
const at = (needle: string, from = 0) => {
  const i = TEXT.indexOf(needle, from);
  return { selectionStart: i + 1, selectionEnd: i + 1 + needle.length };
};

test('splitLines parses labels and content', () => {
  const ls = splitLines(TEXT);
  assert.equal(ls.length, 5);
  assert.equal(ls[2].label, '3');
  assert.equal(ls[2].content, '[ep]silon zeta');
});

test('exact single-line selection', () => {
  const r = locate(TEXT, { text: 'gamma', ...at('gamma'), lineNumberStart: 2, lineNumberEnd: 2 });
  assert.equal(r.status, 'exact');
  assert.equal(r.found, 'gamma');
  assert.deepEqual(r.lines.map((l) => [l.label, l.role]), [['1', 'before'], ['2', 'span'], ['3', 'after']]);
  assert.deepEqual(r.lines[1].highlight, [0, 5]);
});

test('exact multi-line selection whose stored text has the line prefix removed', () => {
  const pos = at('delta-' + V + '3.[ep]');
  const r = locate(TEXT, { text: 'delta-' + V + '[ep]', ...pos, lineNumberStart: 2, lineNumberEnd: 3 });
  assert.equal(r.status, 'exact');
  assert.deepEqual(r.lines.filter((l) => l.role === 'span').map((l) => l.highlight), [[6, 12], [0, 4]]);
  assert.equal(r.lines[0].role, 'before');
  assert.equal(r.lines[r.lines.length - 1].role, 'after');
});

test('off-by-one shift is relocated to the right occurrence', () => {
  const p = at('theta');
  const r = locate(TEXT, { text: 'theta', selectionStart: p.selectionStart + 1, selectionEnd: p.selectionEnd + 1, lineNumberStart: 4, lineNumberEnd: 4 });
  assert.equal(r.status, 'relocated');
  assert.equal(r.found, 'theta');
  assert.equal(r.lines.find((l) => l.role === 'span')?.label, '4');
});

test('re-edited text: string moved to another line, nearest occurrence wins', () => {
  const edited = ['1.zeta', '2.alpha', '3.beta', '4.zeta again'].join(V);
  const r = locate(edited, { text: 'zeta', selectionStart: 200, selectionEnd: 204, lineNumberStart: 4, lineNumberEnd: 4 });
  assert.equal(r.status, 'relocated');
  assert.equal(r.lines.find((l) => l.role === 'span')?.label, '4');
});

test('handshift with empty text uses the line range', () => {
  const r = locate(TEXT, { text: '', selectionStart: 3, selectionEnd: TEXT.length, lineNumberStart: 2, lineNumberEnd: 4 });
  assert.equal(r.status, 'lineRange');
  assert.deepEqual(r.lines.map((l) => l.role), ['before', 'span', 'span', 'span', 'after']);
});

test('unknown string is unanchored but still shows its stored lines', () => {
  const r = locate(TEXT, { text: 'omega', selectionStart: 5, selectionEnd: 10, lineNumberStart: 5, lineNumberEnd: 5 });
  assert.equal(r.status, 'unanchored');
  assert.deepEqual(r.lines.map((l) => [l.label, l.role]), [['4', 'before'], ['5', 'span']]);
  assert.equal(r.lines[1].highlight, undefined);
});

test('missing line numbers fall back to offsets', () => {
  const r = locate(TEXT, { text: 'nothing here', selectionStart: at('iota').selectionStart, selectionEnd: at('iota').selectionEnd, lineNumberStart: null, lineNumberEnd: null });
  assert.equal(r.status, 'unanchored');
  assert.equal(r.lines.find((l) => l.role === 'span')?.label, '5');
});

test('normalised reading at the stored offsets is approximate', () => {
  const p = at('[ep]silon');
  const r = locate(TEXT, { text: '[ep]si1on', ...p, lineNumberStart: 3, lineNumberEnd: 3 });
  assert.equal(r.status, 'approximate');
  assert.equal(r.found, '[ep]silon');
});

test('stored string with a leading line-prefix dot is relocated in the raw text', () => {
  const r = locate(TEXT, { text: '.eta theta', selectionStart: 1, selectionEnd: 3, lineNumberStart: 4, lineNumberEnd: 4 });
  assert.equal(r.status, 'relocated');
  assert.equal(r.lines.find((l) => l.role === 'span')?.label, '4');
});

test('word split over two lines stored without separator and prefix is relocated', () => {
  const r = locate(TEXT, { text: 'delta-[ep]si', selectionStart: 900, selectionEnd: 912, lineNumberStart: 2, lineNumberEnd: 3 });
  assert.equal(r.status, 'relocated');
  assert.deepEqual(r.lines.filter((l) => l.role === 'span').map((l) => l.label), ['2', '3']);
});
