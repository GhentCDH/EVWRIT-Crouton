<template>
  <div class="my-2">
    <div v-if="!textId" class="text-sm italic opacity-60">Save the text first to link images.</div>
    <div v-else-if="error" class="alert alert-error text-sm">{{ error }}</div>
    <div v-else-if="loading" class="text-sm opacity-60">Loading images…</div>
    <PapyrusImage v-else :model-value="papyrus" :height="560" />
  </div>
</template>

<script setup lang="ts">
// Layout component for the Text page (Materiality): the papyrus view for the text this form belongs to.
import { useApi } from '@ghentcdh/crouton-vue';
import { ref, watch } from 'vue';

import PapyrusImage, { type Papyrus } from './PapyrusImage.vue';
import { useRecordId } from '../lib/record-id';

const api = useApi();
const textId = useRecordId();
const papyrus = ref<Papyrus | null>(null);
const loading = ref(false);
const error = ref('');

watch(textId, async (id) => {
  papyrus.value = null; error.value = '';
  if (!id) return;
  loading.value = true;
  try {
    papyrus.value = (await api.get(`/evwrit/papyrus/${id}`)).data;
  } catch (e) {
    error.value = `Could not load the papyrus images: ${String(e)}`;
  } finally {
    loading.value = false;
  }
}, { immediate: true });
</script>
