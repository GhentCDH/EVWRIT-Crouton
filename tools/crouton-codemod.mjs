#!/usr/bin/env node
// EVWRIT crouton codemod. Idempotent; re-run after `crouton update resources --skip-pull --yes`.
//   node tools/crouton-codemod.mjs --sidebar     apply tools/sidebar-map.json + sidebarGroups
//   node tools/crouton-codemod.mjs --lookups     lookup labels + search on FK targets, back-relations embed:false
//   node tools/crouton-codemod.mjs --relations   every manyToOne FK -> autocomplete + label display
//   node tools/crouton-codemod.mjs --hooks       generated hooks.ts (id alias, next id, computed label)
//   node tools/crouton-codemod.mjs --layouts     tools/layouts.mjs (merged per context: form/view/table)
//   node tools/crouton-codemod.mjs --all         everything below
import fs from 'node:fs';
import path from 'node:path';
import { parsePrisma, scalars } from './prisma-model.mjs';
import { LABELS, DEFAULT_LABEL, KEEP_HIDDEN_FK, SUBTABLES } from './codemod-config.mjs';
import { LAYOUTS, COLUMN_LABELS, COLUMN_PROPS, TITLES, WORKBENCH_LINK, annotationFilterCols } from './layouts.mjs';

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


// ---------- model <-> resource ----------
const lc = (s) => s[0].toLowerCase() + s.slice(1);
const loadResources = () => {
  const byModel = {};
  for (const f of resources()) {
    const j = readJson(f);
    if (j.kind === 'custom' || !j.source?.model) continue;
    byModel[j.source.model] = { file: f, dir: path.dirname(f), json: j };
  }
  return byModel;
};
const labelOf = (modelName) => LABELS[modelName] ?? DEFAULT_LABEL;
const opObj = (v) => (v && typeof v === 'object' ? { ...v } : {});
const uniq = (a) => [...new Set(a)];

const lookups = (models, byModel) => {
  let changed = 0;
  const targets = new Set();
  for (const m of Object.values(models)) for (const f of Object.values(m.fields)) if (f.kind === 'manyToOne') targets.add(f.type);
  for (const m of Object.values(models)) {
    const r = byModel[lc(m.name)];
    if (!r) continue;
    const j = r.json;
    const cols = (j.columns ??= {});
    // back-relations: never embed (a gender would otherwise carry 68k persons); keep explicit sub-tables
    for (const f of Object.values(m.fields)) {
      if (!f.isRelation || f.fk) continue;
      const c = cols[f.name] ?? {};
      const target = byModel[lc(f.type)];
      if (!target) continue;
      const sub = SUBTABLES[j.name]?.[f.name];
      if (sub) {
        cols[f.name] = { label: sub, hiddenInTable: true,
          relation: { resource: `../${path.basename(target.dir)}/resource.json`, type: 'oneToMany', ...(f.backFk ? { foreignKey: f.backFk } : {}) },
          fieldInput: { type: 'relation', options: { display: 'table' } } };
        j.operations ??= {};
        const o = opObj(j.operations.findOne);
        o.include = uniq([...(o.include ?? []), f.name]);
        j.operations.findOne = o;
        continue;
      }
      if (c.fieldInput?.type === 'relation') continue;
      cols[f.name] = { ...c, hiddenInTable: true, hiddenInForm: true, hiddenInView: true,
        relation: { resource: `../${path.basename(target.dir)}/resource.json`, type: f.list ? 'oneToMany' : 'oneToOne', ...(f.backFk ? { foreignKey: f.backFk } : {}), embed: false } };
      delete cols[f.name].fieldInput;
    }
    // nullable booleans: start as null, else the create form shows `invalid_union` and blocks saving
    // explicit scalar types: crouton's sub-resource schemas (/<parent>/<child>/schemas) otherwise type
    // Boolean/Int/Float columns as "string" (minLength 1) and the create form can never be saved
    const fkCols = new Set(Object.values(m.fields).filter((g) => g.fk).map((g) => g.fk));
    for (const f of Object.values(m.fields)) {
      if (f.isRelation || f.name === m.pk || fkCols.has(f.name) || !cols[f.name]) continue;
      const t = { Boolean: 'boolean', Int: 'integer', BigInt: 'integer', Float: 'number', Decimal: 'number' }[f.type];
      if (!t) continue;
      cols[f.name].type = f.optional ? { type: [t, 'null'] } : t;
    }
    // booleans: start with the DB default (or null when nullable), else crouton leaves them undefined and blocks Save
    for (const f of Object.values(m.fields)) {
      if (f.type !== 'Boolean' || !cols[f.name]) continue;
      const def = /@default\((true|false)\)/.exec(f.attrs)?.[1];
      const dv = def != null ? def === 'true' : f.optional ? null : false;
      cols[f.name].fieldInput = { type: 'boolean', ...(cols[f.name].fieldInput ?? {}), defaultValue: dv };
    }
    if (targets.has(m.name)) {
      const L = labelOf(m.name);
      const search = L.search.filter((s) => cols[s] || m.fields[s]);
      j.operations ??= {};
      j.operations.findAll = { ...opObj(j.operations.findAll), search };
      const filter = uniq([...(opObj(j.operations.findAll).filter ?? []), ...search, ...(L.searchVia ? [L.searchVia] : [])]);
      j.operations.findAll.filter = filter;
      j.lookup = { labels: [L.expr ? (L.search[0] ?? L.labelKey) : L.display] };
    }
    if (writeJson(r.file, j)) changed++;
  }
  console.log(`lookups: ${changed} file(s) changed`);
};

const relations = (models, byModel, sidebarMap) => {
  let changed = 0;
  for (const m of Object.values(models)) {
    const r = byModel[lc(m.name)];
    if (!r) continue;
    const j = r.json;
    const cols = (j.columns ??= {});
    const isLink = sidebarMap[j.name]?.group === 'links';
    const relNames = [];
    for (const f of Object.values(m.fields)) {
      if (f.kind !== 'manyToOne') continue;
      const T = models[f.type];
      const target = byModel[lc(f.type)];
      if (!target) { console.warn(`relations: no resource for ${f.type} (${j.name}.${f.name})`); continue; }
      const L = labelOf(f.type);
      const route = target.json.route ?? target.json.name;
      const parentFk = (isLink && m.name.startsWith(f.type)) || /@unique\b/.test(m.fields[f.fk]?.attrs ?? '');
      const fkCol = cols[f.fk] ?? {};
      if (KEEP_HIDDEN_FK.has(f.fk) || parentFk) {
        cols[f.fk] = { ...fkCol, hiddenInTable: true, hiddenInForm: true, hiddenInView: true };
        if (parentFk) { delete cols[f.fk].creatable; delete cols[f.fk].updatable; }
      } else {
        const { creatable, updatable, hiddenInForm, relation, ...rest } = fkCol;
        cols[f.fk] = { ...rest, label: fkCol.label ?? (f.name.replace(/Ref$/, '').replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).trim()),
          hiddenInTable: true, hiddenInView: true,
          fieldInput: { type: 'autocomplete', options: { resource: `/${route}/resource.json`, labelKey: L.labelKey, valueKey: T.pk, storeValue: true, clearable: true } } };
      }
      const relCol = cols[f.name] ?? {};
      const { fieldInput, hiddenInTable, hiddenInView, ...relRest } = relCol;
      cols[f.name] = { ...relRest, label: relCol.label ?? cols[f.fk].label, hiddenInForm: true, displayKey: L.display,
        relation: { resource: `../${path.basename(target.dir)}/resource.json`, type: 'manyToOne', foreignKey: f.fk, displayKey: L.display } };
      relNames.push(f.name);
    }
    if (relNames.length) {
      j.operations ??= {};
      for (const op of ['findAll', 'findOne']) {
        const o = opObj(j.operations[op]);
        o.include = uniq([...(o.include ?? []).filter((x) => typeof x !== 'string' || !relNames.includes(x.split('.')[0])), ...relNames]);
        j.operations[op] = o;
      }
    }
    if (writeJson(r.file, j)) changed++;
  }
  console.log(`relations: ${changed} file(s) changed`);
};

const MARK = '// generated by tools/crouton-codemod.mjs (--hooks); hand-edit = remove this line';
const hooks = (models, byModel, sidebarMap) => {
  let changed = 0, kept = [];
  for (const m of Object.values(models)) {
    const r = byModel[lc(m.name)];
    if (!r) continue;
    const f = path.join(r.dir, 'hooks.ts');
    const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
    if (cur && !cur.includes(MARK)) { kept.push(r.json.name); continue; }
    const isLink = sidebarMap[r.json.name]?.group === 'links';
    const m2o = Object.values(m.fields).filter((f) => f.kind === 'manyToOne');
    // one-per-parent records (FK column marked @unique, e.g. text_translation.text_id) behave like link children
    const uniqueFk = !isLink ? Object.values(m.fields).find((f) => !f.isRelation && /@unique\b/.test(f.attrs) && m2o.some((r) => r.fk === f.name)) : null;
    const parent = isLink ? m2o.find((f) => m.name.startsWith(f.type)) : uniqueFk ? m2o.find((r) => r.fk === uniqueFk.name) : null;
    if (parent) {
      const others = uniqueFk ? [] : m2o.filter((f) => f !== parent).map((f) => f.fk);
      const label = uniqueFk ? lc(m.name).replace(/^text/, '').toLowerCase() : (m2o.find((f) => f !== parent)?.name ?? 'item').replace(/([A-Z])/g, ' $1').toLowerCase().trim();
      const incL = m2o.filter((f) => LABELS[f.type]?.expr).map((f) => { const T = models[f.type]; return { rel: f.name, table: T.table, pkColumn: T.pkColumn, pkField: T.pk, expr: LABELS[f.type].expr }; });
      const imp = `import { childOf } from '../../shared/id-alias';${incL.length ? "\nimport { withIncludedLabels } from '../../shared/included-labels';" : ''}`;
      const body = `${MARK}\n${imp}\n\nexport default childOf(${JSON.stringify(m.pk)}, ${JSON.stringify(parent.fk)}, { model: ${JSON.stringify(lc(m.name))}, uniqueWith: ${JSON.stringify(others)}, label: ${JSON.stringify(label)}, parentRoute: ${JSON.stringify(byModel[lc(parent.type)]?.json.route ?? byModel[lc(parent.type)]?.json.name)}${incL.length ? `, extra: withIncludedLabels(${JSON.stringify(incL)})` : ''} });\n`;
      if (cur !== body) { fs.writeFileSync(f, body); changed++; }
      continue;
    }
    const L = LABELS[m.name];
    const imports = ["import { withIdAlias } from '../../shared/id-alias';"];
    // compose inside-out: search-via → included labels → computed label → next id → id alias
    let inner = '';
    if (L?.searchVia) {
      imports.push("import { qAsFilter } from '../../shared/lookup-hooks';");
      inner = `{ beforeFindAll: async (params) => qAsFilter(${JSON.stringify(L.searchVia)}, params) }`;
    }
    const inc = Object.values(m.fields).filter((f) => f.kind === 'manyToOne' && LABELS[f.type]?.expr).map((f) => {
      const T = models[f.type]; const TL = LABELS[f.type];
      return { rel: f.name, table: T.table, pkColumn: T.pkColumn, pkField: T.pk, expr: TL.expr };
    });
    if (inc.length) {
      imports.push("import { withIncludedLabels } from '../../shared/included-labels';");
      inner = `withIncludedLabels(${JSON.stringify(inc)}${inner ? `, ${inner}` : ''})`;
    }
    if (L?.expr) {
      imports.push("import { withComputedLabel } from '../../shared/computed-label';");
      inner = `withComputedLabel({ table: ${JSON.stringify(m.table)}, pkColumn: ${JSON.stringify(m.pkColumn)}, pkField: ${JSON.stringify(m.pk)}, ${L.field ? `field: ${JSON.stringify(L.field)}, ` : ''}expr: ${JSON.stringify(L.expr)} }${inner ? `, ${inner}` : ''})`;
    }
    if (!m.pkHasDefault) {
      imports.push("import { withNextId } from '../../shared/next-id';");
      inner = `withNextId(${JSON.stringify(lc(m.name))}, ${JSON.stringify(m.pk)}${inner ? `, ${inner}` : ''})`;
    }
    const body = `${MARK}\n${imports.join('\n')}\n\nexport default withIdAlias(${JSON.stringify(m.pk)}${inner ? `, ${inner}` : ''});\n`;
    if (cur !== body) { fs.writeFileSync(f, body); changed++; }
  }
  console.log(`hooks: ${changed} file(s) written; hand-written kept: ${kept.join(', ')}`);
};

// crouton-core 0.1.0 builds the table's data schema from its non-relation columns only; a table whose
// columns are all relations gets an empty schema and falls back to a table with NO columns
// (buildView → emptyTableView, CROUTON-ISSUES #36). Put the primary key first in such tables
// (explicit layout items override hiddenInTable). Idempotent: once the PK is listed, nothing changes.
const ensureScalarTableColumn = (j) => {
  const cols = j.columns ?? {};
  const pk = Object.keys(cols).find((k) => cols[k].idField);
  if (!pk) return;
  const items = j.layout?.table?.items
    ?? Object.keys(cols).filter((k) => !cols[k].hiddenInTable).map((id) => ({ id }));
  if (!items.length || !items.every((i) => cols[i.id]?.relation)) return;
  j.layout = { ...(j.layout ?? {}), table: { ...(j.layout?.table ?? { density: 'compact' }), items: [{ id: pk, sortable: true, width: 'xs' }, ...items] } };
  cols[pk].label ??= 'ID';
};

// Annotation lists: the "Selected text" cell gets an "Open in workbench" link (OpenInWorkbench, issue #6).
// Crouton 0.2 only takes a cell renderer from a layout.table item, so a list without one gets the table it shows
// today (its visible columns, in order) as an explicit layout.
const workbenchLinkCell = (j) => {
  const cols = j.columns ?? {};
  if (!WORKBENCH_LINK.includes(j.name) || !cols.textSelection) return;
  const items = j.layout?.table?.items
    ?? Object.keys(cols).filter((k) => !cols[k].hiddenInTable).map((id) => ({ id }));
  const cell = { customComponent: 'OpenInWorkbench' };
  const patched = items.map((i) => {
    const id = typeof i === 'string' ? i : i.id;
    return id === 'textSelection' ? { ...(typeof i === 'string' ? { id } : i), options: { ...(i.options ?? {}), ...cell } } : i;
  });
  j.layout = { ...(j.layout ?? {}), table: { ...(j.layout?.table ?? {}), items: patched } };
};

// Annotation lists: Filters panel on the layer's attributes (issue #16). Keeps existing allowlist entries.
const annotationFilters = (j) => {
  const add = annotationFilterCols(j);
  if (!add.length) return;
  j.operations ??= {};
  const o = opObj(j.operations.findAll);
  o.filter = uniq([...(o.filter ?? []), ...add]);
  j.operations.findAll = o;
};

// Read-only views: crouton 0.2's relation chips are labelled with options.displayKey, which the view schema never
// carries, so they fall back to `id` (absent here) and are empty; a null relation still gets an empty chip.
// Every visible relation item in layout.view gets the RelationLabels component (apps/frontend/src/components)
// with a labelPath. Resources without a hand-made view get one generated from their visible columns (rebuilt on
// every run, so new columns appear). One-to-many link rows hold only ids: on the owning side (text → textLocation)
// findOne includes the other side; on the back side (location → textLocation, tens of thousands of texts) the
// view shows a count instead (a nested include made GET /location/2058 87 MB).
const RELATION_VIEW = 'RelationLabels';
const viewRelations = (j, byName, sidebarMap) => {
  const cols = j.columns ?? {};
  const targetOf = (rel) => byName[path.basename(path.dirname(rel.resource))];
  const modelOf = (t) => { const m = t?.source?.model ?? t?.name ?? ''; return m ? m[0].toUpperCase() + m.slice(1) : ''; };
  const hooksSrc = (() => { try { return fs.readFileSync(path.join(RES, j.name, 'hooks.ts'), 'utf8'); } catch { return ''; } })();
  // a plain column of the target that names it: the computed 'label' only exists where a hook adds it
  const plainName = (t) => {
    const L = labelOf(modelOf(t));
    const own = [L.display, ...(L.search ?? []), 'name', 'title'].find((k) => k && k !== 'label' && t?.columns?.[k]);
    return own ?? 'name';
  };
  const isLink = (col) => sidebarMap[targetOf(cols[col].relation)?.name]?.group === 'links';
  const backSide = (col) => cols[col].relation.type !== 'manyToOne' && isLink(col) && !targetOf(cols[col].relation).name.startsWith(j.name);
  const labelPath = (col) => {
    const c = cols[col];
    const t = targetOf(c.relation);
    if (!t || backSide(col)) return undefined;
    if (c.relation.type === 'manyToOne') {
      const d = c.relation.displayKey ?? c.displayKey;
      const included = hooksSrc.includes(`"rel":"${col}"`);
      return d && (d !== 'label' || included) ? d : plainName(t);
    }
    if (isLink(col)) {
      const other = Object.entries(t.columns ?? {}).find(([, oc]) => oc.relation?.type === 'manyToOne' && oc.relation.foreignKey !== c.relation.foreignKey);
      if (other) return `${other[0]}.${plainName(targetOf(other[1].relation))}`;
    }
    return plainName(t);
  };
  const visible = (col) => cols[col]?.relation && !cols[col].hiddenInView;
  const decorate = (item) => {
    const id = typeof item === 'string' ? item : item?.id;
    if (id && visible(id)) {
      const base = typeof item === 'string' ? { id } : item;
      const lp = labelPath(id);
      const { labelPath: _lp, summary: _s, ...keep } = base.options ?? {};
      return { ...base, options: { ...keep, customComponent: RELATION_VIEW, ...(lp ? { labelPath: lp } : {}), ...(backSide(id) ? { summary: true } : {}) } };
    }
    return item && typeof item === 'object' && Array.isArray(item.items) ? { ...item, items: item.items.map(decorate) } : item;
  };
  // a view this pass generated: a flat list of column ids (with only our options), no container
  const looksGenerated = (v) => !v || (!v.container && (v.items ?? []).every((it) => typeof it === 'string' || (it && Object.keys(it).every((k) => k === 'id' || k === 'options'))));
  const fromLayouts = typeof LAYOUTS[j.name] === 'function' || !!LAYOUTS[j.name]?.view;
  if (!fromLayouts && looksGenerated(j.layout?.view)) {
    const rels = Object.keys(cols).filter(visible);
    if (!rels.length) {
      if (j.layout?.view) { delete j.layout.view; if (!Object.keys(j.layout).length) delete j.layout; }
      return;
    }
    j.layout ??= {};
    j.layout.view = { items: Object.keys(cols).filter((k) => !cols[k].hiddenInView).map((k) => k) };
  }
  if (!j.layout?.view) return;
  j.layout.view = { ...j.layout.view, items: j.layout.view.items.map(decorate) };
  // link rows: include the other side so its name is available (e.g. textLocation.location)
  const nested = Object.keys(cols).filter((k) => visible(k) && cols[k].relation.type !== 'manyToOne' && labelPath(k)?.includes('.'))
    .map((k) => `${k}.${labelPath(k).split('.')[0]}`);
  // drop nested link includes from earlier runs, then add the current ones
  const isOld = (x) => typeof x === 'string' && x.includes('.') && cols[x.split('.')[0]]?.relation && cols[x.split('.')[0]].relation.type !== 'manyToOne' && isLink(x.split('.')[0]);
  const cur = j.operations?.findOne?.include;
  if (nested.length || cur?.some(isOld)) {
    j.operations ??= {};
    const o = opObj(j.operations.findOne ?? j.operations.findAll);
    o.include = uniq([...(o.include ?? []).filter((x) => !isOld(x)), ...nested]);
    j.operations.findOne = o;
  }
};

const layouts = () => {
  let changed = 0;
  const byName = Object.fromEntries(resources().map((f) => { const j = readJson(f); return [j.name, j]; }));
  const sidebarMap = readJson('tools/sidebar-map.json');
  for (const f of resources()) {
    const j = readJson(f);
    const L = typeof LAYOUTS[j.name] === 'function' ? LAYOUTS[j.name](j) : LAYOUTS[j.name];
    const labels = COLUMN_LABELS[j.name];
    const props = COLUMN_PROPS[j.name];
    if (!L && !labels && !props && !TITLES[j.name]) {
      ensureScalarTableColumn(j);
      viewRelations(j, byName, sidebarMap);
      if (writeJson(f, j)) changed++;
      continue;
    }
    if (TITLES[j.name]) j.title = TITLES[j.name];
    for (const [col, extra] of Object.entries(props ?? {})) {
      if (!j.columns?.[col]) continue;
      const cur = j.columns[col];
      j.columns[col] = { ...cur, ...extra, ...(extra.fieldInput ? { fieldInput: { ...(cur.fieldInput ?? {}), ...extra.fieldInput, options: { ...(cur.fieldInput?.options ?? {}), ...(extra.fieldInput.options ?? {}) } } } : {}) };
    }
    if (L) j.layout = { ...(j.layout ?? {}), ...L };
    for (const [col, label] of Object.entries(labels ?? {})) if (j.columns?.[col]) j.columns[col].label = label;
    ensureScalarTableColumn(j);
    workbenchLinkCell(j);
    annotationFilters(j);
    viewRelations(j, byName, sidebarMap);
    if (writeJson(f, j)) changed++;
  }
  console.log(`layouts: ${changed} file(s) changed`);
};

// Delete guard map (task 10.5): for every model, the models that reference it by a foreign key
// (including hand-added Prisma-only relations such as Text.archive). Read by
// apps/backend/src/app/shared/delete-guard.interceptor.ts, which refuses a DELETE with 409 while
// rows still point at the record (crouton-api never runs beforeWrite on delete, CROUTON-ISSUES #30).
const deleteGuards = (models) => {
  const lc = (n) => n[0].toLowerCase() + n.slice(1);
  // friendly resource titles where they exist (TITLES: plural, e.g. 'Text type', 'Keywords'), else split camel case
  const words = (n) => (TITLES[lc(n)] ? TITLES[lc(n)].replace(/s$/, '') : n.replace(/([a-z0-9])([A-Z])/g, '$1 $2')).toLowerCase();
  const guards = {};
  for (const m of Object.values(models).sort((a, b) => a.name.localeCompare(b.name))) {
    for (const f of Object.values(m.fields).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!f.fk || f.fk.includes(',') || !models[f.type]) continue;
      (guards[lc(f.type)] ??= []).push({ model: lc(m.name), fk: f.fk.trim(), label: words(m.name) });
    }
  }
  const out = 'apps/backend/src/app/shared/delete-guards.generated.ts';
  const body = `// generated by tools/crouton-codemod.mjs (--delete-guards) from prisma/default/schema.prisma — do not edit\n`
    + `// route/model (lowerCamel) → models whose foreign key points at it\n`
    + `export const DELETE_GUARDS: Record<string, { model: string; fk: string; label: string }[]> = ${JSON.stringify(guards, null, 2)};\n`;
  const prev = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (prev !== body) fs.writeFileSync(out, body);
  console.log(`delete-guards: ${Object.keys(guards).length} referenced models${prev === body ? ' (unchanged)' : ' (written)'}`);
};

if (all || args.has('--sidebar')) sidebar();
if (all || args.has('--lookups') || args.has('--relations') || args.has('--hooks')) {
  const models = parsePrisma();
  if (all || args.has('--lookups')) lookups(models, loadResources());
  if (all || args.has('--relations')) relations(models, loadResources(), readJson('tools/sidebar-map.json'));
  if (all || args.has('--hooks')) hooks(models, loadResources(), readJson('tools/sidebar-map.json'));
}
if (all || args.has('--layouts')) layouts();
if (all || args.has('--delete-guards')) deleteGuards(parsePrisma());
