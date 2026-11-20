import type { ResourceHooks } from '@ghentcdh/crouton-api';

/**
 * NOT NULL string columns that legitimately hold '' in the DB (derived text versions).
 * crouton adds `minLength: 1` to every non-null string in the form schema (and ignores a column
 * `type` override on prisma resources), so a record with '' there can never be saved: autosave
 * silently does nothing (CROUTON-ISSUES #27). Workaround:
 *   - read (findOne): blank → ' ' so the form validates;
 *   - write: whitespace-only → '' so the DB keeps its original value.
 */
export const withBlankStrings = (fields: readonly string[], extra: ResourceHooks = {}): ResourceHooks => ({
  ...extra,
  afterRead: async (row, ctx) => {
    const r = extra.afterRead ? await extra.afterRead(row, ctx) : row;
    if (!r || typeof r !== 'object') return r;
    const o = { ...(r as Record<string, unknown>) };
    for (const k of fields) if (typeof o[k] === 'string' && (o[k] as string).trim() === '') o[k] = ' ';
    return o;
  },
  beforeWrite: async (data, ctx) => {
    let d = data;
    if (d && typeof d === 'object') {
      const o = { ...(d as Record<string, unknown>) };
      for (const k of fields) if (typeof o[k] === 'string' && (o[k] as string).trim() === '') o[k] = '';
      d = o;
    }
    return extra.beforeWrite ? extra.beforeWrite(d, ctx) : d;
  },
});
