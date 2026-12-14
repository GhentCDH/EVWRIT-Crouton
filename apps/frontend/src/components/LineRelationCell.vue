<template>
  <!-- Same look and click action as crouton's RelationCell for a manyToOne relation (e.g. the annotation
       tables' "Selected text"), with line breaks in the label shown compactly. -->
  <Btn
    v-if="label"
    outline
    size="xs"
    class="px-5 text-gray-500 border-gray-300 max-w-96 [&>span]:flex [&>span]:min-w-0"
    @click="view"
  >
    <Icon :icon="IconEnum.Link" size="sm" class="shrink-0 mr-1" />
    <div class="truncate min-w-0">{{ label }}</div>
  </Btn>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Btn, Icon, IconEnum, useCrouton, useResources } from '@ghentcdh/crouton-vue';
import { formatLines } from '../lib/line-breaks';

type CellOptions = { relationField?: string; displayKey?: string; key?: string; resource?: string };
const props = defineProps<{ data: Record<string, unknown>; column: { id: string }; options?: CellOptions }>();

const get = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);

const related = computed(() => {
  const field = props.options?.relationField;
  return (field ? props.data[field] : undefined) ?? props.data[props.column.id];
});

const label = computed(() => {
  const value = related.value;
  if (value == null) return undefined;
  const text = typeof value === 'object' ? get(value, props.options?.displayKey ?? props.options?.key ?? 'id') : value;
  return text == null ? undefined : formatLines(String(text), 'compact');
});

// Like crouton's RelationCell: open the related record read-only. The original record is passed, not the label.
const crouton = useCrouton();
const view = async () => {
  const resource = props.options?.resource;
  if (!resource) return;
  const form = await crouton.getFormByUri(resource);
  useResources(form, { readonly: true, initialLoad: false, defaultUriParams: { parent: props.data as never } })?.view(related.value);
};
</script>
