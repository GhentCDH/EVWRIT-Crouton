<template>
  <div class="annotation-context-list flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2 border-b border-base-300 pb-2">
      <h3 class="text-sm font-semibold">Annotations in context</h3>
      <span class="text-sm opacity-60">{{ shown.length }} / {{ items.length }}</span>
      <span class="grow" />
      <label :for="`${controlsId}-revision`" class="flex items-center gap-1 text-sm">
        Revision
        <select :id="`${controlsId}-revision`" v-model="revision" class="select select-xs select-bordered">
          <option :value="null">All revisions</option>
          <option v-for="r in revisions" :key="r" :value="r">{{ r || '(none)' }}</option>
        </select>
      </label>
      <label :for="`${controlsId}-anchor`" class="flex items-center gap-1 text-sm">
        Anchor
        <select :id="`${controlsId}-anchor`" v-model="anchor" class="select select-xs select-bordered">
          <option value="">all</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
    </div>

    <div v-if="!items.length" class="text-sm opacity-60">No annotations on this text.</div>

    <div v-else-if="!shown.length" role="status" class="text-sm">
      No annotations match these filters.
      <button type="button" class="btn btn-sm" @click="clearFilters">Clear filters</button>
    </div>
    <p v-if="refreshError" role="alert" class="text-error">{{ refreshError }}
      <button type="button" class="btn btn-sm" @click="reload">Retry refresh</button>
    </p>
    <label :for="`${controlsId}-jump`" v-if="shown.length" class="flex flex-col gap-1 text-sm">
      Jump to annotation
      <select :id="`${controlsId}-jump`" class="select select-bordered" :value="annotationLayers.selectedKey ?? ''" @change="selectAnnotation">
        <option value="">Choose an annotation</option>
        <option v-for="item in shown" :key="item.key" :value="item.key">{{ layerName(item.kind) }} #{{ item.recordId }} · line {{ item.lineStart ?? '?' }}</option>
      </select>
    </label>
    <nav v-if="pageCount > 1" aria-label="Annotation pages" class="flex flex-wrap items-center gap-2">
      <button type="button" class="btn btn-sm" :disabled="page === 1" @click="page--">Previous annotations</button>
      <span>Page {{ page }} of {{ pageCount }}</span>
      <button type="button" class="btn btn-sm" :disabled="page === pageCount" @click="page++">Next annotations</button>
    </nav>
    <article
      v-for="item in pageItems"
      :id="domId(item.key)"
      :key="item.key"
      tabindex="-1"
      class="rounded border border-base-300 p-3"
      :class="{ 'ring-2 ring-primary': annotationLayers.selectedKey === item.key }"
      :style="{ borderLeft: `4px solid ${layerColor(item.kind)}` }"
    >
      <header class="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span class="font-semibold" :style="{ color: layerColor(item.kind) }">{{ layerName(item.kind) }}</span>
        <span class="opacity-60">#{{ item.recordId }}</span>
        <span v-if="item.lineStart != null" class="opacity-60">
          l. {{ item.lineStart }}<template v-if="item.lineEnd != null && item.lineEnd !== item.lineStart">–{{ item.lineEnd }}</template>
        </span>
        <span
          v-if="item.status !== 'exact'"
          class="badge badge-sm"
          :class="STATUS_CLASS[item.status]"
          :title="statusTitle(item)"
        >{{ item.status }}</span>
        <span v-if="item.revisionStatus" class="badge badge-sm badge-ghost">{{ item.revisionStatus }}</span>
        <span class="grow" />
        <button type="button" :aria-label="`Edit ${layerName(item.kind)} annotation ${item.recordId}`" class="btn btn-sm btn-primary" @click="edit(item)">Edit</button>
      </header>

      <div v-if="errors[item.key]" class="alert alert-error mb-2 py-1 text-sm">{{ errors[item.key] }}</div>
      <div class="font-serif text-base leading-relaxed">
        <div
          v-for="line in visibleLines(item)"
          :key="line.index"
          class="flex gap-3"
          :class="{ 'opacity-50': line.role !== 'span' }"
        >
          <span class="w-10 shrink-0 text-right font-sans text-xs leading-7 opacity-60">{{ line.label ?? '' }}</span>
          <span v-if="line.highlight" class="whitespace-pre-wrap">{{ line.content.slice(0, line.highlight[0])
            }}<mark :style="{ background: tint(item.kind), color: 'inherit' }">{{ line.content.slice(line.highlight[0], line.highlight[1]) }}</mark>{{
              line.content.slice(line.highlight[1]) }}</span>
          <span v-else class="whitespace-pre-wrap">{{ line.content }}</span>
        </div>
        <div v-if="hiddenSpanLines(item) > 0" class="ml-13 text-xs opacity-60">… {{ hiddenSpanLines(item) }} more lines</div>
      </div>

      <div v-if="item.chips.length" class="mt-2 flex flex-wrap gap-1">
        <span v-for="(c, i) in item.chips" :key="i" class="badge badge-sm badge-outline h-auto py-0.5">
          <span class="opacity-60">{{ c.attr }}:</span>&nbsp;{{ c.value }}
        </span>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { useApi } from '@ghentcdh/crouton-vue';
import { computed, nextTick, ref, useId, watch, type PropType } from 'vue';

import { annotationLayers, publishAnnotationRefresh, scopeAnnotationSelection, isLayerVisible, layerColor, layerName, type AnnotationItem as Item } from '../lib/annotation-layers';
import { useEditModal } from '../lib/edit-modal';
import { useFormContext } from 'vee-validate';
import { useRecordId } from '../lib/record-id';

const props = defineProps({
  modelValue: { type: Object as PropType<{ items: Item[] } | null>, default: null },
  appliedOptions: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
});

const controlsId = useId();
const STATUSES = ['exact', 'approximate', 'relocated', 'lineRange', 'unanchored'];
const STATUS_CLASS: Record<string, string> = {
  approximate: 'badge-info', relocated: 'badge-warning', lineRange: 'badge-neutral', unanchored: 'badge-error',
};
const MAX_SPAN_LINES = 4;

const textId = useRecordId(); // the text (workbench form, or the Text page form when embedded)
const api = useApi();
const form = useFormContext();
watch(textId, scopeAnnotationSelection, { immediate: true });
const openEditModal = useEditModal();

const items = ref<Item[]>([]);
watch(() => props.modelValue, (v) => { items.value = v?.items ?? []; }, { immediate: true });

const revision = ref<string | null>(null);
const anchor = ref('');
const revisions = computed(() => [...new Set(items.value.map((i) => i.revisionStatus ?? ''))].sort());

const shown = computed(() => items.value.filter((i) =>
  isLayerVisible(i.kind)
  && (revision.value === null || (i.revisionStatus ?? '') === revision.value)
  && (!anchor.value || i.status === anchor.value)));

const page = ref(1);
const PAGE_SIZE = 20;
const pageCount = computed(() => Math.max(1, Math.ceil(shown.value.length / PAGE_SIZE)));
const pageItems = computed(() => shown.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE));
watch([revision, anchor, () => annotationLayers.visible], () => { page.value = 1; }, { deep: true });
watch(pageCount, (count) => { page.value = Math.min(page.value, count); });

const domId = (key: string) => `ann-${textId.value}-${key.replace(/[^a-z0-9]/gi, '-')}`;
const tint = (kind: string) => `${layerColor(kind)}33`;

const visibleLines = (item: Item) => {
  const span = item.lines.filter((l) => l.role === 'span');
  if (span.length <= MAX_SPAN_LINES) return item.lines;
  const keep = new Set(span.slice(0, MAX_SPAN_LINES).map((l) => l.index));
  return item.lines.filter((l) => l.role === 'before' || keep.has(l.index));
};
const hiddenSpanLines = (item: Item) => Math.max(0, item.lines.filter((l) => l.role === 'span').length - MAX_SPAN_LINES);

const statusTitle = (item: Item) => {
  switch (item.status) {
    case 'approximate': return `Text at the stored position differs slightly.\nStored: ${item.storedText}\nFound:  ${item.found ?? ''}`;
    case 'relocated': return `Stored offsets did not match; shown where the stored text was found.\nStored: ${item.storedText}`;
    case 'lineRange': return 'Shown by its line range (no selected characters stored).';
    case 'unanchored': return `Stored text not found in the current text; shown at its stored lines.\nStored: ${item.storedText}`;
    default: return '';
  }
};

const clearFilters = () => {
  revision.value = null;
  anchor.value = '';
  for (const key of Object.keys(annotationLayers.visible)) annotationLayers.visible[key] = true;
};
const selectAnnotation = (event: Event) => {
  annotationLayers.selectedKey = (event.target as HTMLSelectElement).value || null;
};
const refreshError = ref('');
const reload = async () => {
  const id = textId.value;
  if (!id) return;
  refreshError.value = '';
  try {
    const { data } = await api.get(`/annotatedText/${id}`);
    if (id !== textId.value) return;
    items.value = data.annotationList?.items ?? [];
    publishAnnotationRefresh(id, data.annotatedText);
    // This field is a read-only workbench summary, never a research edit.
    if (form && 'annotationCount' in form.values) form.resetField('annotationCount', { value: data.annotationCount });
  } catch {
    refreshError.value = 'The annotation was saved, but the display could not be refreshed.';
  }
};

const errors = ref<Record<string, string>>({});
const edit = async (item: Item) => {
  const title = String(form?.values?.title ?? `EVWRIT ${textId.value}`);
  const context = `${title} · EVWRIT ${textId.value}\n${layerName(item.kind)} #${item.recordId} · Lines ${item.lineStart ?? '?'}–${item.lineEnd ?? item.lineStart ?? '?'} · Anchor: ${item.status}\n${item.storedText || item.lines.map((line) => line.content).join('\n')}\n${statusTitle(item)}`;
  const saved = await openEditModal(item.resource, item.recordId, { context }) as { error?: string } | null;
  if (saved?.error) { errors.value = { ...errors.value, [item.key]: saved.error }; return; }
  delete errors.value[item.key];
  if (saved) await reload();
};

// clicking an annotation in the viewer scrolls to its card
watch(() => annotationLayers.selectedKey, async (key) => {
  if (!key) return;
  if (!shown.value.some((item) => item.key === key)) {
    revision.value = null; anchor.value = '';
    await nextTick();
  }
  const index = shown.value.findIndex((item) => item.key === key);
  if (index >= 0) page.value = Math.floor(index / PAGE_SIZE) + 1;
  await nextTick();
  const card = document.getElementById(domId(key));
  card?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  card?.focus({ preventScroll: true });
});
</script>
