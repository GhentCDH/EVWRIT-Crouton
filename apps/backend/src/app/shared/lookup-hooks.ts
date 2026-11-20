import type { ResourceHooks } from '@ghentcdh/crouton-api';

/**
 * Workaround for a crouton 0.1.0 mismatch: crouton-vue resolves an autocomplete's
 * current value with `?filter=<valueKey>:<v>:eq`, but crouton-api has no `eq`
 * operator, so it falls back to `contains` and Prisma rejects it on Int columns.
 * Rewrite `field:v:eq` → `field:[v]:in` (a supported operator, JSON-parsed).
 */
const toIn = (raw: string): string => {
  const m = /^([^:]+):(.*):eq$/.exec(raw);
  if (!m) return raw;
  const [, field, value] = m;
  const num = Number(value);
  const item = value !== '' && !Number.isNaN(num) ? num : value;
  return `${field}:${JSON.stringify([item])}:in`;
};

export const fixEqFilters = <T>(params: T): T => {
  const p = params as unknown as { filter?: string | string[] };
  if (!p || p.filter == null) return params;
  const filter = Array.isArray(p.filter) ? p.filter.map(toIn) : toIn(p.filter);
  return { ...(params as object), filter } as T;
};

export const lookupHooks: ResourceHooks = {
  beforeFindAll: async (params) => fixEqFilters(params),
};

export default lookupHooks;

/**
 * Search a resource through a relation path (crouton 0.1.0 `findAll.search` only accepts own columns):
 * moves `?q=` into a `<path>:<q>:contains` filter. The path must be in `operations.findAll.filter`.
 */
export const qAsFilter = <T>(path: string, params: T): T => {
  const p = params as unknown as { q?: string; filter?: string | string[] };
  if (!p?.q) return params;
  const extra = `${path}:${p.q}:contains`;
  const filter = p.filter == null ? [extra] : Array.isArray(p.filter) ? [...p.filter, extra] : [p.filter, extra];
  const rest: Record<string, unknown> = { ...p };
  delete rest.q;
  return { ...(rest as object), filter } as T;
};
