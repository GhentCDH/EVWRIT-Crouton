/**
 * Search a resource through a relation path (`findAll.search` only accepts own columns, still so in crouton 0.2):
 * moves `?q=` into a `<path>:<q>:contains` filter. Since crouton 0.2, filters added by a hook
 * don't need to be in `operations.findAll.filter`.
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
