import type { CustomRepository } from '@ghentcdh/crouton-api';
import { Prisma, type PrismaClient } from '@crouton/generated-default-client';
import { locate, type AnchorStatus, type ContextLine } from '../../shared/anchor';
import { loadPapyrus, type Papyrus } from '../../shared/papyrus';
import { titleSearchWhere } from './search';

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

export type AnnotationChip = { attr: string; value: string };

/** One annotation with its text context, for the in-context list (AnnotationContextList.vue). */
export type AnnotationItem = {
  key: string; // same as ViewerAnnotation.id
  kind: string; // typography, orthography, …
  resource: string; // crouton resource used to edit it
  recordId: number;
  status: AnchorStatus;
  storedText: string;
  found: string | null;
  lineStart: number | null;
  lineEnd: number | null;
  lines: ContextLine[];
  chips: AnnotationChip[];
  revisionStatus: string | null;
};

export type AnnotatedTextRow = {
  id: number;
  title: string;
  tmId: number | null;
  annotationCount: number;
  annotatedText?: { text: string; annotations: ViewerAnnotation[] };
  annotationList?: { items: AnnotationItem[] };
  /** text images + measurements for the papyrus view next to the viewer (task 11.1) */
  papyrus?: Papyrus;
  /** read-only, shown in collapsed sections under the text (issue #3) */
  apparatus?: string;
  translation?: string;
  translationLanguage?: string;
};

/** vertical tabs separate lines in the DB; show them as newlines */
const lines = (s: string | null | undefined) => (s ?? '').split('\u000b').join('\n').trim();

// ---- attribute chips, built generically from the Prisma datamodel ----
type DmmfField = { name: string; kind: string; type: string; isList: boolean };
const MODELS: Array<{ name: string; fields: DmmfField[] }> = (Prisma as unknown as { dmmf: { datamodel: { models: Array<{ name: string; fields: DmmfField[] }> } } }).dmmf.datamodel.models;
const lcFirst = (x: string) => x[0].toLowerCase() + x.slice(1);
/** many-to-one relation fields of an annotation model (except its anchor) */
const attrRelations = (relation: string): DmmfField[] => {
  const m = MODELS.find((x) => lcFirst(x.name) === relation);
  return (m?.fields ?? []).filter((f) => f.kind === 'object' && !f.isList && f.type !== 'TextSelection' && f.type !== 'Level' && f.type !== 'GenericTextStructure' && f.type !== 'LayoutTextStructure');
};
const LABEL_KEYS = ['name', 'title', 'nameGr', 'label', 'type', 'category'];
const labelOf = (o: Record<string, unknown> | null): string | null => {
  if (!o) return null;
  for (const k of LABEL_KEYS) if (typeof o[k] === 'string' && o[k]) return o[k] as string;
  return null;
};
const humanize = (rel: string) =>
  rel.replace(/^annotation/, '').replace(/(Orthography|Lexis|Morphology|Typography)$/, '').replace(/^textStructure/, '').replace(/Ref$/, '').replace(/([A-Z])/g, ' $1').trim().replace(/^./, (c) => c.toUpperCase());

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
    // Crouton forwards free-text search through the context, separately from filters.
    const where = titleSearchWhere(ctx.q, params.filter);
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
      select: {
        textId: true, title: true, tmId: true, text: true, apparatus: true, noKnownTranslation: true,
        textTranslation: { select: { text: true, isoLanguageId: true } },
      },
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

    // full annotation rows (with their vocabulary relations) per kind
    const idsByRelation = new Map<string, number[]>();
    for (const sel of selections as unknown as Array<Record<string, unknown>>) {
      for (const src of SOURCES) for (const row of (sel[src.relation] as Array<Record<string, number>>) ?? []) {
        const ids = idsByRelation.get(src.relation) ?? [];
        ids.push(row[src.idField]);
        idsByRelation.set(src.relation, ids);
      }
    }
    const rowsByKey = new Map<string, Record<string, unknown>>();
    await Promise.all(SOURCES.map(async (src) => {
      const ids = idsByRelation.get(src.relation);
      if (!ids?.length) return;
      const rels = attrRelations(src.relation);
      const delegate = (prisma as unknown as Record<string, { findMany: (a: unknown) => Promise<Array<Record<string, unknown>>> }>)[src.relation];
      const rows = await delegate.findMany({ where: { [src.idField]: { in: ids } }, include: Object.fromEntries(rels.map((r) => [r.name, true])) });
      for (const r of rows) rowsByKey.set(`${src.label}:${r[src.idField]}`, r);
    }));

    const annotations: ViewerAnnotation[] = [];
    const items: AnnotationItem[] = [];
    for (const sel of selections as unknown as Array<Record<string, unknown>>) {
      const anchor = locate(text.text, {
        text: sel.text as string | null,
        selectionStart: sel.selectionStart as number | null,
        selectionEnd: sel.selectionEnd as number | null,
        lineNumberStart: sel.lineNumberStart as number | null,
        lineNumberEnd: sel.lineNumberEnd as number | null,
      });
      // viewer offsets: 1-based, inclusive end; use the located span when we have one
      const start = anchor.start != null ? anchor.start + 1 : (sel.selectionStart as number);
      const end = anchor.end != null ? Math.max(start, anchor.end) : Math.max(start, (sel.selectionEnd as number) - 1);
      for (const s of SOURCES) {
        for (const row of (sel[s.relation] as Array<Record<string, number>>) ?? []) {
          const key = `${s.label}:${row[s.idField]}`;
          annotations.push({ id: key, start, end, label: s.label, target: s.target, selectedText: sel.text as string });
          const full = rowsByKey.get(key) ?? {};
          const chips: AnnotationChip[] = [];
          for (const r of attrRelations(s.relation)) {
            const v = labelOf(full[r.name] as Record<string, unknown> | null);
            if (v) chips.push({ attr: humanize(r.name), value: v });
          }
          for (const extra of ['internalHandNum', 'genericTextStructurePartNumber', 'components', 'comment']) {
            if (full[extra] != null && full[extra] !== '') chips.push({ attr: humanize(extra), value: String(full[extra]) });
          }
          items.push({
            key, kind: s.label, resource: s.relation, recordId: row[s.idField], status: anchor.status,
            storedText: (sel.text as string) ?? '', found: anchor.found,
            lineStart: (sel.lineNumberStart as number | null) ?? null, lineEnd: (sel.lineNumberEnd as number | null) ?? null,
            lines: anchor.lines, chips,
            revisionStatus: (full.revisionStatus as string | null) ?? null,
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
      annotatedText: { text: text.text.split('\u000b').join('\n'), annotations },
      annotationList: { items },
      papyrus: await loadPapyrus(prisma, text.textId),
      apparatus: lines(text.apparatus) || 'No critical apparatus.',
      translation: lines(text.textTranslation?.text) || (text.noKnownTranslation ? 'No known translation.' : 'No translation.'),
      translationLanguage: text.textTranslation?.isoLanguageId ?? '',
    };
  },
};

export default repository;
