#!/usr/bin/env node
// Reports every manyToOne FK that is not wired as an editable autocomplete (except deliberate hidden ones).
import fs from 'node:fs';
import path from 'node:path';
import { parsePrisma } from './prisma-model.mjs';
import { KEEP_HIDDEN_FK } from './codemod-config.mjs';
const RES = 'apps/backend/src/app/resources';
const map = JSON.parse(fs.readFileSync('tools/sidebar-map.json', 'utf8'));
const byModel = {};
const allResources = [];
for (const d of fs.readdirSync(RES)) {
  const f = path.join(RES, d, 'resource.json');
  if (!fs.existsSync(f)) continue;
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  allResources.push(j);
  const model = j.source?.model;
  // A secondary resource such as textMateriality only exposes a subset of the model.
  if (model && (!byModel[model] || j.name === model)) byModel[model] = j;
}
const lc = (s) => s[0].toLowerCase() + s.slice(1);
let total = 0, ok = 0, hidden = 0; const bad = [];
for (const m of Object.values(parsePrisma())) {
  const j = byModel[lc(m.name)];
  if (!j) continue;
  for (const f of Object.values(m.fields)) {
    if (f.kind !== 'manyToOne') continue;
    total++;
    const c = j.columns?.[f.fk] ?? {};
    const parentFk = (map[j.name]?.group === 'links' && m.name.startsWith(f.type)) || /@unique\b/.test(m.fields[f.fk]?.attrs ?? '');
    if (KEEP_HIDDEN_FK.has(f.fk) || parentFk) {
      if (parentFk && (c.creatable === false || c.updatable === false)) bad.push(`${j.name}.${f.fk}: parent FK not creatable`); else hidden++;
      continue;
    }
    const okc = c.fieldInput?.type === 'autocomplete' && c.fieldInput.options?.resource && !c.hiddenInForm && c.creatable !== false && c.updatable !== false && !c.relation;
    const rel = j.columns?.[f.name]?.relation?.type === 'manyToOne';
    if (okc && rel) ok++; else bad.push(`${j.name}.${f.fk}`);
  }
}
// a read-only view shows an autocomplete FK as its raw id (#14): views must use the relation column
const rawView = [];
const walk = (j, items) => (items ?? []).forEach((it) => {
  if (it?.items) return walk(j, it.items);
  const id = typeof it === 'string' ? it : it?.id;
  if (id && j.columns?.[id]?.fieldInput?.type === 'autocomplete' && !it?.options?.customComponent) rawView.push(`${j.name}.${id}`);
});
for (const j of allResources) walk(j, j.layout?.view?.items);
console.log(`FKs: ${total}; wired: ${ok}; deliberately hidden: ${hidden}; unwired: ${bad.length}; raw FK ids in views: ${rawView.length}`);
for (const b of bad) console.log('  ' + b);
for (const b of rawView) console.log('  view shows raw id: ' + b);
process.exit(bad.length || rawView.length ? 1 : 0);
