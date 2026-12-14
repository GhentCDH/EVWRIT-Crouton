import { isCustomFormat, rankWith } from '@ghentcdh/crouton-vue';
import { markRaw } from 'vue';

import LineText from './components/LineText.vue';
import LineTextCell from './components/LineTextCell.vue';
import LineRelationCell from './components/LineRelationCell.vue';

// Line breaks stored as U+000B (issue #15). Display only: see lib/line-breaks.ts.

/** Read-only `textarea` fields (view modals) show line breaks in the chosen compact/expanded mode. */
export const lineReadonlyRenderers = [
  { tester: rankWith(14, isCustomFormat('textarea')), renderer: markRaw(LineText) },
];

type CellElement = { type?: string; options?: Record<string, unknown> };

/** Table cells always show line breaks compactly. */
export const lineCellRenderers = [
  // crouton's own TextCell has rank 10
  { tester: (e: CellElement) => (e.type === 'TextCell' ? 11 : -1), renderer: markRaw(LineTextCell) },
  // crouton's RelationCell (rank 20) for manyToOne relations, e.g. the annotation tables' "Selected text"
  {
    tester: (e: CellElement) =>
      e.type === 'RecordCell' && e.options?.relationType === 'manyToOne' && !e.options?.customComponent ? 21 : -1,
    renderer: markRaw(LineRelationCell),
  },
];
