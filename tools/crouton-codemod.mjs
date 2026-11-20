#!/usr/bin/env node
// EVWRIT crouton codemod. Idempotent; re-run after `crouton update resources --skip-pull --yes`.
//   node tools/crouton-codemod.mjs --sidebar     apply tools/sidebar-map.json + sidebarGroups
//   node tools/crouton-codemod.mjs --all         everything below
import fs from 'node:fs';
import path from 'node:path';

const RES = 'apps/backend/src/app/resources';
const args = new Set(process.argv.slice(2));
const all = args.has('--all');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, j) => {
  const s = JSON.stringify(j, null, 2) + '\n';
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== s) { fs.writeFileSync(f, s); return true; }
  return false;
};
const resources = () => fs.readdirSync(RES).map((d) => path.join(RES, d, 'resource.json')).filter((f) => fs.existsSync(f));

export const SIDEBAR_GROUPS = {
  texts: { label: 'Texts', position: 1 },
  people: { label: 'People', position: 2 },
  places: { label: 'Places', position: 3 },
  archives: { label: 'Archives & projects', position: 4 },
  annotations: { label: 'Annotations', position: 5 },
  textStructure: { label: 'Text structure', position: 6 },
  vocabText: { label: 'Admin · Vocabularies: text & materiality', position: 50 },
  vocabPeople: { label: 'Admin · Vocabularies: people & levels', position: 51 },
  vocabAnnotation: { label: 'Admin · Vocabularies: annotation layers', position: 52 },
  links: { label: 'Admin · Link tables', position: 60 },
  records: { label: 'Admin · Records', position: 61 },
};

const sidebar = () => {
  const map = readJson('tools/sidebar-map.json');
  const cfg = readJson('crouton.json');
  cfg.sidebarGroups = SIDEBAR_GROUPS;
  let changed = writeJson('crouton.json', cfg) ? 1 : 0;
  for (const f of resources()) {
    const j = readJson(f);
    const m = map[j.name];
    if (!m) { console.warn(`sidebar: no mapping for ${j.name}`); continue; }
    if (!SIDEBAR_GROUPS[m.group]) throw new Error(`unknown group ${m.group} for ${j.name}`);
    j.sidebar = { ...(j.sidebar ?? {}), hide: false, group: m.group, ...(m.position != null ? { position: m.position } : {}), ...(m.label ? { label: m.label } : {}) };
    if (m.position == null) delete j.sidebar.position;
    if (writeJson(f, j)) changed++;
  }
  console.log(`sidebar: ${changed} file(s) changed`);
};

if (all || args.has('--sidebar')) sidebar();
