<template>
  <div v-if="textId" class="edition-help">
    <p>The edition is locked because annotation positions refer to its characters. Use the annotation workbench to read the text with its images and annotations.</p>
    <details>
      <summary>Read and copy the edition</summary>
      <div class="edition-reading" dir="auto">{{ values.text }}</div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useFormContext } from 'vee-validate';
import { useRecordId } from '../lib/record-id';
const form = useFormContext();
const textId = useRecordId();
const values = computed(() => (form?.values ?? {}) as Record<string, unknown>);
</script>
