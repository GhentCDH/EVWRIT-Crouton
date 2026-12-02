import type { ControlElement, JsonSchema } from '@jsonforms/core';
import type { PropType } from 'vue';

export type RelationLabelsOptions = {
  /** Dot path to the label on each related record, e.g. "name" or "location.name". */
  labelPath?: string;
  /** Back side of a large link table (e.g. a location's texts): show a count, not one chip per row. */
  summary?: boolean;
  [key: string]: unknown;
};

export const RelationLabelsProperties = {
  modelValue: { type: [Object, Array] as PropType<Record<string, unknown> | Record<string, unknown>[] | null>, default: null },
  appliedOptions: { type: Object as PropType<RelationLabelsOptions>, default: () => ({}) },
  uischema: { type: Object as PropType<ControlElement>, required: true as const },
  schema: { type: Object as PropType<JsonSchema>, required: true as const },
};
