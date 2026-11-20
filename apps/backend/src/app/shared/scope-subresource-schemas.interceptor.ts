import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';

/**
 * Fixes CROUTON-ISSUES #29 (task 11.7).
 *
 * When a child is opened inline from its parent's sub-table, crouton-vue renders the child's form from
 * `GET /<parent>/<child>/schemas`. In that payload crouton-api points the child's OWN one-to-many
 * sub-tables at the unscoped top-level resource:
 *     resource "/attestation/schemas", resourceUri "/attestation", uri "/attestation"
 * so level 4825 opened under text 4769 listed every attestation in the DB (and its delete buttons acted
 * on other levels' rows). The standalone `GET /<child>/schemas` has the correct, scoped values:
 *     resource "/level/attestation/schemas", resourceUri "/level/attestation", uri "/level/{id}/attestation"
 * This interceptor rewrites the nested payload to those values. Many-to-one controls (autocompletes,
 * chips) are left alone; already scoped controls (uri containing "{id}") are skipped, so it is idempotent.
 */
const SUB_SCHEMAS = /^\/([^/]+)\/([^/]+)\/schemas\/?$/;

type Json = Record<string, unknown>;

export const scopeNestedRelations = (payload: unknown, child: string): number => {
  let changed = 0;
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') return;
    const o = (node as Json)['options'] as Json | undefined;
    if (o && o['format'] === 'relation' && o['relationType'] !== 'manyToOne') {
      const uri = typeof o['uri'] === 'string' ? (o['uri'] as string) : '';
      const target = typeof o['resourceUri'] === 'string' ? /^\/([^/{}]+)$/.exec(o['resourceUri'] as string)?.[1] : undefined;
      if (target && !uri.includes('{id}')) {
        o['resource'] = `/${child}/${target}/schemas`;
        o['resourceUri'] = `/${child}/${target}`;
        o['uri'] = `/${child}/{id}/${target}`;
        changed++;
      }
    }
    for (const v of Object.values(node as Json)) walk(v);
  };
  walk(payload);
  return changed;
};

@Injectable()
export class ScopeSubresourceSchemasInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ method?: string; path?: string }>();
    const m = req?.method === 'GET' ? SUB_SCHEMAS.exec((req.path ?? '').replace(/^\/api(?=\/)/, '')) : null;
    if (!m) return next.handle();
    const child = m[2];
    return next.handle().pipe(map((body) => { scopeNestedRelations(body, child); return body; }));
  }
}
