<template>
  <TextCell :data="cellData" :column="column" :options="options" />
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { TextCell } from '@ghentcdh/crouton-vue';
import { formatLines } from '../lib/line-breaks';

type Column = { id: string; options?: { dataPath?: string } };
const props = defineProps<{ data: Record<string, unknown>; column: Column; options?: Record<string, unknown> }>();

// Tables always show line breaks compactly. Only the copy handed to crouton's TextCell changes, not the row data.
const cellData = computed(() => {
  const key = props.column.options?.dataPath ?? props.column.id;
  const v = props.data[key];
  return typeof v === 'string' ? { ...props.data, [key]: formatLines(v, 'compact') } : props.data;
});
</script>
