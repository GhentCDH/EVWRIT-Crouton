import type { ResourceHooks } from '@ghentcdh/crouton-api';

export interface IncludedLabelSpec {
  /** relation field on this resource's rows, e.g. "level" */
  rel: string;
  /** target table / pk column / pk field and SQL label expression (alias `main`) */
  table: string;
  pkColumn: string;
  pkField: string;
  expr: string;
}

/**
 * Adds `label` to included many-to-one objects (row[rel].label), computed in SQL, so tables/views can
 * show composite labels ("bgu.1.321rpdupl · L1", "Grammateus (secretary)") without including whole
 * nested records (crouton includes have no `select`). One query per relation per page.
 */
export const withIncludedLabels = (specs: IncludedLabelSpec[], extra: ResourceHooks = {}): ResourceHooks => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const enrich = async (prisma: any, rows: Record<string, any>[]) => {
    for (const s of specs) {
      const ids = [...new Set(rows.map((r) => r?.[s.rel]?.[s.pkField]).filter((v) => v != null).map(Number))];
      if (!ids.length) continue;
      const sql = `SELECT main."${s.pkColumn}" AS id, (${s.expr})::text AS label FROM "${s.table}" main WHERE main."${s.pkColumn}" = ANY($1::int[])`;
      const res: { id: number; label: string }[] = await prisma.$queryRawUnsafe(sql, ids);
      const byId = new Map(res.map((x) => [Number(x.id), x.label]));
      for (const r of rows) {
        const o = r?.[s.rel];
        if (o && typeof o === 'object') o.label = byId.get(Number(o[s.pkField])) ?? null;
      }
    }
    return rows;
  };
  return {
    ...extra,
    afterFindAll: async (rows, ctx) => {
      const r = extra.afterFindAll ? await extra.afterFindAll(rows, ctx) : rows;
      return Array.isArray(r) ? enrich(ctx.prisma, r as Record<string, any>[]) : r; // eslint-disable-line @typescript-eslint/no-explicit-any
    },
    afterRead: async (row, ctx) => {
      const r = extra.afterRead ? await extra.afterRead(row, ctx) : row;
      if (!r || typeof r !== 'object') return r;
      // findAll pages are enriched in afterFindAll; here only findOne and sub-resource rows
      const needs = specs.some((s) => (r as Record<string, any>)[s.rel] && (r as Record<string, any>)[s.rel].label === undefined); // eslint-disable-line @typescript-eslint/no-explicit-any
      if (!needs) return r;
      const [e] = await enrich(ctx.prisma, [r as Record<string, any>]); // eslint-disable-line @typescript-eslint/no-explicit-any
      return e;
    },
  };
};
