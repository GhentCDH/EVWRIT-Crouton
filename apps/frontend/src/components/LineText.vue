<template>
  <!-- Same markup as crouton's read-only control (ReadonlyLabel + StringValue), with line breaks formatted. -->
  <div class="flex flex-row h-full">
    <div
      class="text-xs bg-base-200 p-2 h-full border-b border-gray-200 max-w-96 last-of-type:border-b-0 text-left font-semibold text-text-accent flex items-center"
      style="min-width: 150px"
    >
      <span>{{ wrapper.label }}</span>
    </div>
    <div class="h-full p-2 whitespace-pre-wrap break-words overflow-hidden min-w-0 text-sm">
      <p v-if="display" dir="auto">{{ display }}</p>
      <p v-else class="text-gray-500 text-sm">— · <small>Not set</small></p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useControlBinding, type ControlElement, type JsonSchema } from '@ghentcdh/crouton-vue';
import { formatLines, lineMode } from '../lib/line-breaks';

const props = defineProps<{ uischema: ControlElement; schema: JsonSchema }>();
const { wrapper, value } = useControlBinding(props.uischema, props.schema);
const display = computed(() => {
  const v = value.value;
  if (v == null || v === '') return '';
  return typeof v === 'string' ? formatLines(v, lineMode.value) : String(v);
});
</script>
