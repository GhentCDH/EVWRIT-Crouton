<template>
  <div class="edition-help-wrap flex flex-col gap-2">
    <div class="line-mode flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Line breaks">
      <span class="opacity-70">Line breaks:</span>
      <div class="join">
        <button
          v-for="m in modes"
          :key="m.value"
          type="button"
          class="btn btn-xs join-item"
          :class="lineMode === m.value ? 'btn-primary' : 'btn-outline'"
          :aria-pressed="lineMode === m.value"
          :title="m.title"
          @click="lineMode = m.value"
        >{{ m.label }}</button>
      </div>
    </div>
    <div v-if="textId" class="edition-help">
      <p>The edition is locked because annotation positions refer to its characters. Use the annotation workbench to read the text with its images and annotations.</p>
      <details>
        <summary>Read and copy the edition</summary>
        <div class="edition-reading" dir="auto">{{ reading }}</div>
      </details>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useFormContext } from 'vee-validate';
import { useRecordId } from '../lib/record-id';
import { formatLines, lineMode, type LineMode } from '../lib/line-breaks';
const form = useFormContext();
const textId = useRecordId();
const values = computed(() => (form?.values ?? {}) as Record<string, unknown>);
const reading = computed(() => (typeof values.value.text === 'string' ? formatLines(values.value.text, lineMode.value) : values.value.text));
const modes: { value: LineMode; label: string; title: string }[] = [
  { value: 'compact', label: 'Compact', title: 'Show line breaks as |' },
  { value: 'expanded', label: 'Expanded', title: 'Show each line on its own row' },
];
</script>
