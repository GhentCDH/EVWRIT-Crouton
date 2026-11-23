/** Combine the workbench title search with the existing raw title filters. */
export const titleSearchWhere = (q: string | undefined, filter: unknown) => {
  const terms: string[] = [];
  if (q?.trim()) terms.push(q.trim());
  const filters = Array.isArray(filter) ? filter : filter ? [filter] : [];
  for (const raw of filters) {
    if (typeof raw !== 'string') continue;
    const [field, ...rest] = raw.split(':');
    if (field !== 'title' || !rest.length) continue;
    // Retain the workbench's title-contains filter behavior, including colons in titles.
    const value = rest.length > 1 ? rest.slice(0, -1).join(':') : rest[0];
    if (!value) continue;
    let decoded = value;
    try { decoded = decodeURIComponent(value); } catch { /* Literal percent signs are valid title text. */ }
    if (decoded.trim()) terms.push(decoded.trim());
  }
  return terms.length ? {
    AND: [...new Set(terms)].map((term) => ({ title: { contains: term, mode: 'insensitive' as const } })),
  } : {};
};
