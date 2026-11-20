import { CallHandler, ConflictException, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { from, mergeMap, type Observable } from 'rxjs';

import client from '../data-sources/default';
import { DELETE_GUARDS } from './delete-guards.generated';

/**
 * Task 10.5: refuse to delete a record that other rows still point at.
 *
 * crouton-api 0.1.0 never runs `beforeWrite` for deletes (CROUTON-ISSUES #30), so a hook cannot veto.
 * Without this, such a delete hits the DB foreign key (NoAction) and answers a bare 500, and for
 * relations without a DB foreign key (text.archive_id) it silently leaves dangling ids.
 * Handles `DELETE /<route>/<id>` and `DELETE /<parent>/<pid>/<child>/<cid>`; the referencing models
 * come from the codemod-generated DELETE_GUARDS map (prisma/default/schema.prisma).
 */
const TOP = /^\/([^/]+)\/(\d+)\/?$/;
const CHILD = /^\/[^/]+\/[^/]+\/([^/]+)\/(\d+)\/?$/;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const delegates = client as unknown as Record<string, { count: (args: any) => Promise<number> }>;

export const usageOf = async (route: string, id: number): Promise<string[]> => {
  const refs = DELETE_GUARDS[route] ?? [];
  const counts = await Promise.all(refs.map(async (r) => {
    const d = delegates[r.model];
    return d ? { label: r.label, n: await d.count({ where: { [r.fk]: id } }) } : { label: r.label, n: 0 };
  }));
  const byLabel = new Map<string, number>();
  for (const c of counts) if (c.n > 0) byLabel.set(c.label, (byLabel.get(c.label) ?? 0) + c.n);
  return [...byLabel].map(([label, n]) => `${n} ${label}${n === 1 ? '' : 's'}`);
};

@Injectable()
export class DeleteGuardInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ method?: string; path?: string }>();
    if (req?.method !== 'DELETE') return next.handle();
    const path = (req.path ?? '').replace(/^\/api(?=\/)/, '');
    const m = CHILD.exec(path) ?? TOP.exec(path);
    if (!m || !DELETE_GUARDS[m[1]]) return next.handle();
    const [, route, id] = m;
    return from(usageOf(route, Number(id))).pipe(mergeMap((used) => {
      if (used.length) throw new ConflictException(`Cannot delete: still used by ${used.join(', ')}. Remove or re-link those first.`);
      return next.handle();
    }));
  }
}
