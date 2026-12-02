<template>
  <!-- Same markup as crouton-vue's (unexported) ReadonlyLabel, which wraps every view row. -->
  <div class="flex flex-row h-full relation-labels">
    <div class="text-xs bg-base-200 p-2 h-full border-b border-gray-200 max-w-96 last-of-type:border-b-0 text-left font-semibold text-text-accent flex items-center" style="min-width: 150px">
      <span>{{ wrapper.label }}</span>
    </div>
    <div class="h-full p-2 whitespace-pre-wrap break-words overflow-hidden min-w-0 text-sm">
      <p v-if="appliedOptions.summary && items.length" class="text-sm">{{ items.length.toLocaleString() }} {{ items.length === 1 ? 'record' : 'records' }}</p>
      <div v-else-if="items.length" class="flex flex-wrap gap-2 items-center">
        <RelationButton v-for="(item, i) in items" :key="i" :options="{ displayKey: LABEL }" :value="{ ...item, [LABEL]: labelOf(item) }" @view="view(item)" />
      </div>
      <!-- crouton's own empty-value text (NotSetValue) -->
      <p v-else class="text-gray-500 text-sm">— · <small>Not set</small></p>
    </div>
  </div>
</template>

<script setup lang="ts">
// Read-only view of a relation column (many-to-one object or one-to-many list) that shows each related
// record's name. crouton 0.2's RelationReadonlyRenderer labels chips with options.displayKey, which the view
// schema never carries, so it falls back to `id` (absent on EVWRIT records) and also draws an empty chip for a
// null relation. Wired on view layout items by tools/crouton-codemod.mjs (--layouts): options.customComponent
// "RelationLabels" + labelPath. Clicking a chip opens the related record's view, as crouton's chip does.
import { computed } from 'vue';
import { RelationButton, useRelationBinding } from '@ghentcdh/crouton-vue';
import { RelationLabelsProperties } from './RelationLabels.properties';

defineOptions({ inheritAttrs: false });
const props = defineProps(RelationLabelsProperties);
const { resource, wrapper } = useRelationBinding(props.uischema, props.schema, true);

type Row = Record<string, unknown>;
const at = (row: Row, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Row)[k] : undefined), row);
const labelOf = (row: Row): string => {
  const path = props.appliedOptions.labelPath;
  const candidates = [path ? at(row, path) : undefined, row.name, row.title, row.label];
  const hit = candidates.find((v) => v !== undefined && v !== null && String(v).trim() !== '');
  if (hit !== undefined) return String(hit);
  const key = Object.keys(row).find((k) => k.endsWith('Id') && typeof row[k] === 'number');
  return key ? `#${row[key]}` : '';
};
const items = computed<Row[]>(() => {
  const v = props.modelValue;
  const list = Array.isArray(v) ? v : v ? [v] : [];
  return list.filter((row): row is Row => !!row && typeof row === 'object' && (props.appliedOptions.summary || labelOf(row) !== ''));
});
// RelationButton shows value[options.displayKey]: give each chip a copy of the row with the resolved label.
const LABEL = '__relationLabel';
const view = (row: Row) => resource.value?.view(row);
</script>
