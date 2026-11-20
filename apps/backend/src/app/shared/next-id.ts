import type { ResourceHooks } from '@ghentcdh/crouton-api';

/**
 * Id generation for EVWRIT tables whose primary key has no DB default
 * (text, level, attestation, ancient_person, location, archive, …).
 * New id = max(max(id) in DB, last id handed out by this process) + 1.
 * The per-process memo makes two creates in quick succession get different ids
 * without a DB lock (the backend runs as a single process). User decision 2026-11-20:
 * plain max+1, no schema change.
 */
const lastIssued = new Map<string, number>();

export const nextId = async (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prisma: any,
  model: string,
  idField: string,
): Promise<number> => {
  const agg = await prisma[model].aggregate({ _max: { [idField]: true } });
  const dbMax = Number(agg?._max?.[idField] ?? 0);
  const next = Math.max(dbMax, lastIssued.get(model) ?? 0) + 1;
  lastIssued.set(model, next);
  return next;
};

/** Wrap hooks so that `create` fills `<idField>` when it is missing. */
export const withNextId = (model: string, idField: string, extra: ResourceHooks = {}): ResourceHooks => ({
  ...extra,
  beforeWrite: async (data, ctx) => {
    let d = data as Record<string, unknown>;
    if (ctx.op === 'create' && d && (d[idField] === undefined || d[idField] === null)) {
      d = { ...d, [idField]: await nextId(ctx.prisma, model, idField) };
    }
    return extra.beforeWrite ? extra.beforeWrite(d, ctx) : d;
  },
});
