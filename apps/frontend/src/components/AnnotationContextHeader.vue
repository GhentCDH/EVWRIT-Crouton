<template>
  <p v-if="error" role="status" class="text-sm">{{ error }}</p>
  <div v-if="ctx" ref="root" class="mb-2 rounded border border-base-300 bg-base-200 p-2 text-sm">
    <div class="flex flex-wrap gap-x-3">
      <span class="font-semibold">{{ ctx.title }}</span>
      <span>EVWRIT {{ ctx.textId }}</span>
      <span v-if="ctx.tmId" class="opacity-70">TM {{ ctx.tmId }}</span>
      <span v-if="ctx.era">{{ ctx.era }}</span>
      <span v-if="years">{{ years }}</span>
      <span v-if="ctx.archive" class="opacity-70">Archive: {{ ctx.archive }}</span>
      <a v-if="workbench" :href="router.resolve(workbench).href" class="btn btn-outline btn-primary btn-xs" @click.prevent="openWorkbench">Open in workbench</a>
    </div>
    <div v-for="l in ctx.levels" :key="l.levelId" class="text-xs opacity-80">
      <span class="font-semibold">L{{ l.number }}</span> {{ l.summary || '—' }}
    </div>
  </div>
</template>

<script setup lang="ts">
// Read-only text context above an annotation form (task 11.6; FileMaker Annotations screen, right column):
// title, TM id, era, years, archive and per level the text type / goal / role / production stage.
// The selection id comes from the annotation form's own values (works in the edit modal and admin pages).
import { useApi } from '@ghentcdh/crouton-vue';
import { computed, nextTick, ref, watch } from 'vue';
import { useFormContext } from 'vee-validate';
import { useRoute, useRouter } from 'vue-router';

import { useRecordId } from '../lib/record-id';
import { ANNOTATION_KINDS, annotationResourceOf, listUrl, workbenchLocation } from '../lib/workbench-link';

type Ctx = {
  textId: number; title: string; tmId: number | null; era: string | null; yearBegin: number | null; yearEnd: number | null;
  archive: string | null; levels: { levelId: number; number: number | null; summary: string }[];
};

const api = useApi();
const selectionId = useRecordId('textSelectionId');
const form = useFormContext();
const route = useRoute();
const router = useRouter();
// "Open in workbench" only for a record of the annotation list on screen (issue #6): not on the workbench, and
// not for a child record opened from another list (e.g. a structure annotation under its generic structure)
const workbench = computed(() => {
  const resource = annotationResourceOf(route.path);
  const id = resource ? (form?.values as Record<string, unknown> | undefined)?.[`${resource}Id`] : undefined;
  if (!resource || id == null || !ctx.value) return null;
  return workbenchLocation(ctx.value.textId, ANNOTATION_KINDS[resource], id as number, listUrl(route));
});
const root = ref<HTMLElement>();
const openWorkbench = async () => {
  const target = workbench.value;
  if (!target) return;
  // a route change alone leaves crouton's record dialog open over the workbench: close it first (as WorkspaceHeader)
  root.value?.closest('dialog, [role="dialog"]')
    ?.querySelector<HTMLButtonElement>('button[aria-label="Close"], button[title="Close"]')?.click();
  await nextTick();
  await router.push(target);
};
const ctx = ref<Ctx | null>(null);
const error = ref('');
const years = computed(() => {
  const c = ctx.value;
  if (!c || c.yearBegin == null) return '';
  return c.yearEnd != null && c.yearEnd !== c.yearBegin ? `${c.yearBegin}–${c.yearEnd}` : String(c.yearBegin);
});

watch(selectionId, async (id, _old, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  error.value = '';
  ctx.value = null;
  if (!id) return;
  try {
    const response = await api.get(`/evwrit/selection/${id}/context`);
    if (current) ctx.value = response.data;
  } catch {
    if (current) error.value = 'Text context could not be loaded. Close and reopen the editor to retry.';
  }
}, { immediate: true });
</script>
