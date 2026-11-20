import type { CustomRepository } from '@ghentcdh/crouton-api';
import type { PrismaClient } from '@crouton/generated-default-client';

/**
 * Read-only view of an EVWRIT text together with all annotations anchored on it.
 *
 * Every annotation table points at `text_selection`, whose offsets are 1-based on
 * `text.text`, with `selection_end` exclusive: the annotated characters are
 * `text.text.substring(selection_start - 1, selection_end - 1)`. They are passed on
 * 1-based with an inclusive end, which the viewer reads with `startOffset: 1`.
 */

export type AnnotationTarget = 'highlight' | 'underline' | 'gutter';

export type ViewerAnnotation = {
  id: string;
  start: number;
  end: number;
  /** annotation kind, e.g. `typography` — used for colour, legend and toggles */
  label: string;
  target: AnnotationTarget;
  /** the characters as stored on the text selection (may be a normalised reading) */
  selectedText: string;
};

export type AnnotatedTextRow = {
  id: number;
  title: string;
  tmId: number | null;
  annotationCount: number;
  annotatedText?: { text: string; annotations: ViewerAnnotation[] };
};

/** Annotation tables that reference text_selection, with how each is drawn. */
const SOURCES = [
  { relation: 'typographyAnnotation', idField: 'typographyAnnotationId', label: 'typography', target: 'highlight' },
  { relation: 'orthographyAnnotation', idField: 'orthographyAnnotationId', label: 'orthography', target: 'highlight' },
  { relation: 'morphoSyntacticalAnnotation', idField: 'morphoSyntacticalAnnotationId', label: 'morpho_syntactical', target: 'highlight' },
  { relation: 'morphologyAnnotation', idField: 'morphologyAnnotationId', label: 'morphology', target: 'highlight' },
  { relation: 'lexisAnnotation', idField: 'lexisAnnotationId', label: 'lexis', target: 'highlight' },
  { relation: 'languageAnnotation', idField: 'languageAnnotationId', label: 'language', target: 'highlight' },
  { relation: 'handshiftAnnotation', idField: 'handshiftAnnotationId', label: 'handshift', target: 'gutter' },
  { relation: 'genericTextStructure', idField: 'genericTextStructureId', label: 'gts', target: 'gutter' },
  { relation: 'layoutTextStructure', idField: 'layoutTextStructureId', label: 'lts', target: 'gutter' },
  { relation: 'genericTextStructureAnnotation', idField: 'genericTextStructureAnnotationId', label: 'gtsa', target: 'underline' },
  { relation: 'layoutTextStructureAnnotation', idField: 'layoutTextStructureAnnotationId', label: 'ltsa', target: 'underline' },
] as const;

/** Raw SQL table names, same order as SOURCES (used for counting). */
const TABLES = [
  'typography_annotation', 'orthography_annotation', 'morpho_syntactical_annotation', 'morphology_annotation',
  'lexis_annotation', 'language_annotation', 'handshift_annotation', 'generic_text_structure',
  'layout_text_structure', 'generic_text_structure_annotation', 'layout_text_structure_annotation',
];

const SORTABLE: Record<string, string> = { id: 'textId', title: 'title', tmId: 'tmId' };

/** Pull the search term out of crouton's raw `field:value:operator` filter strings. */
const titleFilter = (filter: unknown): string | undefined => {
  const raw = (Array.isArray(filter) ? filter : filter ? [filter] : []) as string[];
  for (const f of raw) {
    const [field, ...rest] = String(f).split(':');
    if (field === 'title' && rest.length) {
      const value = rest.length > 1 ? rest.slice(0, -1).join(':') : rest[0];
      if (value) return decodeURIComponent(value);
    }
  }
  return undefined;
};

const countAnnotations = async (prisma: PrismaClient, textIds: number[]): Promise<Map<number, number>> => {
  if (!textIds.length) return new Map();
  const union = TABLES.map((t) => `select text_selection_id from public.${t}`).join(' union all ');
  const rows = await prisma.$queryRawUnsafe<{ text_id: number; n: bigint }[]>(
    `select s.text_id, count(*) as n from (${union}) a
       join public.text_selection s using (text_selection_id)
      where s.text_id = any($1::int[]) group by s.text_id`,
    textIds,
  );
  return new Map(rows.map((r) => [Number(r.text_id), Number(r.n)]));
};

const repository: CustomRepository<AnnotatedTextRow, PrismaClient> = {
  findAll: async (params, ctx) => {
    const prisma = ctx.prisma as PrismaClient;
    const search = titleFilter(params.filter);
    const where = search ? { title: { contains: search, mode: 'insensitive' as const } } : {};
    const sortField = SORTABLE[params.sort as string] ?? 'title';
    const [texts, count] = await Promise.all([
      prisma.text.findMany({
        where,
        select: { textId: true, title: true, tmId: true },
        orderBy: { [sortField]: params.sortDir === 'desc' ? 'desc' : 'asc' },
        skip: ctx.offset,
        take: params.pageSize,
      }),
      prisma.text.count({ where }),
    ]);
    const counts = await countAnnotations(prisma, texts.map((t) => t.textId));
    return {
      data: texts.map((t) => ({
        id: t.textId,
        title: t.title,
        tmId: t.tmId,
        annotationCount: counts.get(t.textId) ?? 0,
      })),
      count,
    };
  },

  findOne: async (id, ctx) => {
    const prisma = ctx.prisma as PrismaClient;
    const text = await prisma.text.findUnique({
      where: { textId: Number(id) },
      select: { textId: true, title: true, tmId: true, text: true },
    });
    if (!text) return null;

    const include = Object.fromEntries(
      SOURCES.map((s) => [s.relation, { select: { [s.idField]: true } }]),
    );
    const selections = await prisma.textSelection.findMany({
      where: { textId: text.textId },
      orderBy: { selectionStart: 'asc' },
      include,
    });

    const annotations: ViewerAnnotation[] = [];
    for (const sel of selections as unknown as Array<Record<string, unknown>>) {
      const start = sel.selectionStart as number;
      const end = Math.max(start, (sel.selectionEnd as number) - 1);
      for (const s of SOURCES) {
        for (const row of (sel[s.relation] as Array<Record<string, number>>) ?? []) {
          annotations.push({
            id: `${s.label}:${row[s.idField]}`,
            start,
            end,
            label: s.label,
            target: s.target,
            selectedText: sel.text as string,
          });
        }
      }
    }

    return {
      id: text.textId,
      title: text.title,
      tmId: text.tmId,
      annotationCount: annotations.length,
      // Lines are separated by vertical tabs in the DB; "\n" keeps every offset intact.
      annotatedText: { text: text.text.replace(/\u000b/g, '\n'), annotations },
    };
  },
};

export default repository;
