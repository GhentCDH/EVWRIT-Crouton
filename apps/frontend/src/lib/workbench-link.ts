import type { LocationQuery, RouteLocationNormalizedLoaded, RouteLocationRaw } from 'vue-router';

/** Annotation resource (route) -> workbench annotation kind; keys match `<kind>:<id>` in annotatedText. */
export const ANNOTATION_KINDS: Record<string, string> = {
  typographyAnnotation: 'typography',
  orthographyAnnotation: 'orthography',
  morphoSyntacticalAnnotation: 'morpho_syntactical',
  morphologyAnnotation: 'morphology',
  lexisAnnotation: 'lexis',
  languageAnnotation: 'language',
  handshiftAnnotation: 'handshift',
  genericTextStructure: 'gts',
  layoutTextStructure: 'lts',
  genericTextStructureAnnotation: 'gtsa',
  layoutTextStructureAnnotation: 'ltsa',
};

/** The annotation resource whose list is on screen (`/crouton/<resource>`), if any. */
export const annotationResourceOf = (path: string) => {
  const name = path.match(/^\/crouton\/([^/?#]+)/)?.[1];
  return name && name in ANNOTATION_KINDS ? name : undefined;
};

/** Current list URL without the record that is open in it (?id=&event=), so Back lands on the list itself. */
export const listUrl = (route: RouteLocationNormalizedLoaded) => {
  const query: LocationQuery = { ...route.query };
  delete query.id;
  delete query.event;
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) for (const x of [v].flat()) if (x != null) search.append(k, x);
  const qs = search.toString();
  return qs ? `${route.path}?${qs}` : route.path;
};

/**
 * In-app route to the annotation workbench with one annotation selected. Always use router.push: a cold load of
 * this URL shows the workbench list instead of the record (CROUTON-ISSUES #15).
 */
export const workbenchLocation = (textId: string | number, kind: string, annotationId: string | number, returnTo?: string): RouteLocationRaw => ({
  path: '/crouton/annotatedText',
  query: { id: String(textId), event: 'update', annotation: `${kind}:${annotationId}`, ...(returnTo ? { returnTo } : {}) },
});

/** `returnTo` values the workbench header accepts: the text page or an annotation list. */
export const returnTarget = (value: unknown) => {
  if (typeof value !== 'string') return undefined;
  if (value.startsWith('/crouton/text?')) return { url: value, label: 'Return to text' };
  if (annotationResourceOf(value)) return { url: value, label: 'Back to annotations' };
  return undefined;
};
