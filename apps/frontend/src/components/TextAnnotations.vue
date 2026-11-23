<template>
  <div class="text-annotations flex flex-col gap-4">
    <div v-if="loading" class="text-sm opacity-60">Loading annotations…</div>
    <div v-else-if="error" class="text-sm text-error">{{ error }}</div>
    <template v-else-if="data">
      <AnnotatedTextViewer :model-value="data.annotatedText" />
      <AnnotationContextList :model-value="data.annotationList" />
    </template>
  </div>
</template>

<script setup lang="ts">
// Layout component for the Text page: crouton passes no props to layout components,
// so the text id comes from the form context (useRecordId) and the data from /api/annotatedText/:id.
import { useApi } from '@ghentcdh/crouton-vue';
import { ref, watch } from 'vue';

import AnnotatedTextViewer from './AnnotatedTextViewer.vue';
import AnnotationContextList from './AnnotationContextList.vue';
import type { AnnotationItem } from '../lib/annotation-layers';
import { useRecordId } from '../lib/record-id';

const textId = useRecordId();
const api = useApi();
type AnnotationData = { annotatedText: import('./AnnotatedTextViewer.properties').AnnotatedTextValue; annotationList: { items: AnnotationItem[] } };
const data = ref<AnnotationData | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

watch(textId, async (id, _old, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  data.value = null;
  error.value = null;
  if (!id) return;
  loading.value = true;
  try {
    const response = await api.get(`/annotatedText/${id}`);
    if (current) data.value = response.data;
  } catch (e) {
    if (current) error.value = `Could not load annotations: ${String(e)}`;
  } finally {
    if (current) loading.value = false;
  }
}, { immediate: true });
</script>
