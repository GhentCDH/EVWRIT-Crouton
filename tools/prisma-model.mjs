// Minimal schema.prisma parser for the EVWRIT codemod.
import fs from 'node:fs';
export const parsePrisma = (file = 'prisma/default/schema.prisma') => {
  const src = fs.readFileSync(file, 'utf8');
  const models = {};
  for (const m of src.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const [, name, body] = m;
    const model = { name, table: name, fields: {}, pk: null, pkHasDefault: false };
    const map = /@@map\("([^"]+)"\)/.exec(body);
    if (map) model.table = map[1];
    for (const line of body.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('//') || t.startsWith('@@')) continue;
      const fm = /^(\w+)\s+(\w+)(\[\]|\?)?\s*(.*)$/.exec(t);
      if (!fm) continue;
      const [, fname, type, mod, rest] = fm;
      const f = { name: fname, type, list: mod === '[]', optional: mod === '?', column: fname, attrs: rest };
      const col = /@map\("([^"]+)"\)/.exec(rest);
      if (col) f.column = col[1];
      const rel = /@relation\(([^)]*)\)/.exec(rest);
      if (rel) {
        const fields = /fields:\s*\[([^\]]*)\]/.exec(rel[1]);
        const refs = /references:\s*\[([^\]]*)\]/.exec(rel[1]);
        if (fields) f.fk = fields[1].trim(); if (refs) f.ref = refs[1].trim();
      }
      if (/@id\b/.test(rest)) { model.pk = fname; model.pkColumn = f.column; model.pkHasDefault = /@default\(/.test(rest); }
      model.fields[fname] = f;
    }
    models[name] = model;
  }
  // classify relation fields
  for (const model of Object.values(models)) {
    for (const f of Object.values(model.fields)) {
      f.isRelation = !!models[f.type];
      if (f.isRelation) f.kind = f.fk ? 'manyToOne' : f.list ? 'oneToMany' : 'oneToOne';
    }
  }
  // back-relation FK: find the matching manyToOne on the other side
  for (const model of Object.values(models)) {
    for (const f of Object.values(model.fields)) {
      if (!f.isRelation || f.fk) continue;
      const other = models[f.type];
      const back = Object.values(other.fields).find((g) => g.isRelation && g.fk && g.type === model.name);
      if (back) f.backFk = back.fk;
    }
  }
  return models;
};
export const scalars = (m) => Object.values(m.fields).filter((f) => !f.isRelation);
