import { ConflictException } from '@nestjs/common';
import type { ResourceHooks } from '@ghentcdh/crouton-api';
import { fixEqFilters } from './lookup-hooks';

/**
 * Workaround for crouton 0.1.0: the frontend relation controls (sub-tables) read the
 * parent record id from `formValues.id` and build `/<route>/{id}/<child>` from it.
 * EVWRIT tables use `<table>_id` primary keys (textId, levelId, …), so without an `id`
 * field every sub-table shows "Create first the main object…".
 * afterRead adds `id` as an alias of the real PK; beforeWrite strips it again.
 */
export const withIdAlias = (idField: string, extra: ResourceHooks = {}): ResourceHooks => ({
  ...extra,
  beforeFindAll: async (params, ctx) => {
    const fixed = fixEqFilters(params);
    return extra.beforeFindAll ? extra.beforeFindAll(fixed, ctx) : fixed;
  },
  afterRead: async (row, ctx) => {
    const r = extra.afterRead ? await extra.afterRead(row, ctx) : row;
    if (!r || typeof r !== 'object' || !(idField in r)) return r;
    return { ...r, id: (r as Record<string, unknown>)[idField] };
  },
  beforeWrite: async (data, ctx) => {
    let d = data;
    if (d && typeof d === 'object' && 'id' in d) {
      const rest = { ...(d as Record<string, unknown>) };
      delete rest.id;
      d = rest;
    }
    return extra.beforeWrite ? extra.beforeWrite(d, ctx) : d;
  },
});

/**
 * Hooks for a link-table sub-resource mounted under a parent (e.g. text/:id/textKeyword):
 * crouton 0.1.0 does not fill the parent FK on create, so Prisma rejects the insert (500).
 * Sets `<parentFk>` from ctx.parent.id on create; also applies the id alias.
 */
export interface ChildOptions {
  /** Prisma model delegate name of the link table, e.g. "textKeyword". */
  model?: string;
  /** Other FK column(s) that, together with the parent FK, are unique (link tables). */
  uniqueWith?: string[];
  /** Human label for the conflict message, e.g. "keyword". */
  label?: string;
  /** Route of the parent this link table belongs to (e.g. "text"). The parent FK is only
   *  back-filled from ctx.parent when the sub-table is mounted under that route; crouton itself
   *  sets the FK of whichever parent it is mounted under (e.g. location → locationId). */
  parentRoute?: string;
  extra?: ResourceHooks;
}

export const childOf = (idField: string, parentFk: string, opts: ChildOptions = {}): ResourceHooks => {
  const extra = opts.extra ?? {};
  return withIdAlias(idField, {
    ...extra,
    beforeWrite: async (data, ctx) => {
      let d = data as Record<string, unknown>;
      const parent = ctx.parent;
      const underParent = parent?.id != null && (!opts.parentRoute || parent.route === opts.parentRoute);
      if (ctx.op === 'create' && underParent && d && d[parentFk] == null) {
        const pid = Number(parent?.id);
        d = { ...d, [parentFk]: Number.isNaN(pid) ? parent?.id : pid };
      }
      if ((ctx.op === 'create' || ctx.op === 'update' || ctx.op === 'patch') && opts.model && opts.uniqueWith && d) {
        const where: Record<string, unknown> = {};
        const parentVal = d[parentFk] ?? (underParent ? Number(parent?.id) : undefined);
        if (parentVal != null) where[parentFk] = parentVal;
        for (const k of opts.uniqueWith) if (d[k] != null) where[k] = d[k];
        if (Object.keys(where).length === opts.uniqueWith.length + 1) {
          if (ctx.id != null) where[idField] = { not: Number(ctx.id) };
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const delegate = (ctx.prisma as any)[opts.model];
          if (delegate && (await delegate.findFirst({ where }))) {
            throw new ConflictException(opts.uniqueWith.length ? `This ${opts.label ?? 'item'} is already linked.` : `This record already has a ${opts.label ?? 'child'}.`);
          }
        }
      }
      return extra.beforeWrite ? extra.beforeWrite(d, ctx) : d;
    },
  });
};
