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
// so the text id comes from the page route (?id=…) and the data from /api/annotatedText/:id.
import { useApi } from '@ghentcdh/crouton-vue';
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import AnnotatedTextViewer from './AnnotatedTextViewer.vue';
import AnnotationContextList from './AnnotationContextList.vue';

const route = useRoute();
const api = useApi();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const data = ref<any>(null);
const loading = ref(false);
const error = ref<string | null>(null);

watch(() => route.query.id, async (id) => {
  data.value = null;
  error.value = null;
  if (!id) return;
  loading.value = true;
  try {
    data.value = (await api.get(`/annotatedText/${id}`)).data;
  } catch (e) {
    error.value = `Could not load annotations: ${String(e)}`;
  } finally {
    loading.value = false;
  }
}, { immediate: true });
</script>
