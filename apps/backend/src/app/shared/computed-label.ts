import type { ResourceHooks } from '@ghentcdh/crouton-api';

/**
 * Adds a `label` field computed by SQL, as a workaround for crouton 0.1.0 computed columns:
 * they query `main."<prismaIdField>"` (e.g. "levelId") instead of the DB column ("level_id"),
 * which fails on every case-formatted schema.
 * One batched query per list page (afterFindAll) and one per record (afterRead on findOne).
 * `expr` is SQL using `main` as alias of `table`, e.g. `(SELECT t.title FROM text t WHERE t.text_id = main.text_id)`.
 */
export const withComputedLabel = (
  opts: { table: string; pkColumn: string; pkField: string; expr: string; field?: string },
  extra: ResourceHooks = {},
): ResourceHooks => {
  const field = opts.field ?? 'label';
  const sql = `SELECT main."${opts.pkColumn}" AS id, (${opts.expr})::text AS label FROM "${opts.table}" main WHERE main."${opts.pkColumn}" = ANY($1::int[])`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fetchLabels = async (prisma: any, ids: number[]): Promise<Map<number, string>> => {
    if (!ids.length) return new Map();
    const rows: { id: number; label: string }[] = await prisma.$queryRawUnsafe(sql, ids);
    return new Map(rows.map((r) => [Number(r.id), r.label]));
  };
  return {
    ...extra,
    afterFindAll: async (rows, ctx) => {
      const r = extra.afterFindAll ? await extra.afterFindAll(rows, ctx) : rows;
      if (!Array.isArray(r)) return r;
      const rs = r as Record<string, unknown>[];
      const labels = await fetchLabels(ctx.prisma, rs.map((x) => Number(x[opts.pkField])));
      return rs.map((x) => ({ ...x, [field]: labels.get(Number(x[opts.pkField])) ?? null }));
    },
    afterRead: async (row, ctx) => {
      const r = extra.afterRead ? await extra.afterRead(row, ctx) : row;
      if (ctx.op !== 'findOne' || !r || typeof r !== 'object') return r;
      const id = Number((r as Record<string, unknown>)[opts.pkField]);
      const labels = await fetchLabels(ctx.prisma, [id]);
      return { ...(r as object), [field]: labels.get(id) ?? null };
    },
  };
};
