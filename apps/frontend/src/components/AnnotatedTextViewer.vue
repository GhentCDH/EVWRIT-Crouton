<template>
  <div class="annotated-text-viewer flex flex-col gap-3">
    <div v-if="!value" class="text-sm opacity-60">No text loaded.</div>

    <template v-else>
      <div class="annotation-layer-controls flex flex-wrap gap-2" role="group" aria-label="Annotation types">
        <label
          v-for="type in types"
          :key="type.label"
          :for="`${containerId}-${type.label}`"
          class="flex cursor-pointer items-center gap-2 rounded border border-base-300 px-2 py-1 text-sm"
          :class="{ 'opacity-40': !visible[type.label] }"
        >
          <input :id="`${containerId}-${type.label}`" v-model="visible[type.label]" type="checkbox" class="checkbox checkbox-xs" />
          <span class="inline-block h-3 w-3 rounded-sm" :style="{ background: colorOf(type.label) }" />
          <span>{{ nameOf(type.label) }}</span>
          <span class="opacity-60">{{ type.count }}</span>
        </label>
      </div>

      <div :id="containerId" class="annotated-text-viewer__text" />

      <div v-if="selected" class="rounded border border-base-300 p-3 text-sm">
        <span class="font-semibold">{{ nameOf(selected.label) }}</span>
        <span class="opacity-60"> · #{{ selected.id.split(':')[1] }}</span>
        <div v-if="selected.selectedText" class="mt-1 font-serif text-base">{{ selected.selectedText }}</div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import '@ghentcdh/annotated-text/style.css';
import {
  createAnnotatedText,
  createGutterStyle,
  createHighlightStyle,
  createUnderlineStyle,
  TextLineAdapter,
} from '@ghentcdh/annotated-text';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { annotationLayers, annotationRefresh, scopeAnnotationSelection, layerColor, layerName } from '../lib/annotation-layers';
import { useRecordId } from '../lib/record-id';
import { AnnotatedTextViewerProperties, type ViewerAnnotation } from './AnnotatedTextViewer.properties';

const props = defineProps(AnnotatedTextViewerProperties);
const route = useRoute();
const textId = useRecordId();
watch(textId, scopeAnnotationSelection, { immediate: true });
const value = computed(() => annotationRefresh.textId === textId.value && annotationRefresh.viewer
  ? annotationRefresh.viewer : props.modelValue);

// palette + layer visibility shared with AnnotationContextList
const colorOf = layerColor;
const nameOf = layerName;

const containerId = `annotated-text-${Math.random().toString(36).slice(2, 10)}`;
const visible = annotationLayers.visible;
const selected = ref<ViewerAnnotation | null>(null);

const types = computed(() => {
  const counts = new Map<string, number>();
  for (const a of value.value?.annotations ?? []) counts.set(a.label, (counts.get(a.label) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count }));
});

const visibleAnnotations = computed(() =>
  (value.value?.annotations ?? []).filter((a) => visible[a.label] !== false),
);

const styleFor = (a: ViewerAnnotation) => {
  const color = colorOf(a.label);
  if (a.target === 'gutter') return { default: createGutterStyle(color) };
  if (a.target === 'underline') return { default: createUnderlineStyle(color) };
  return { default: createHighlightStyle(color) };
};

let instance: ReturnType<typeof createAnnotatedText<ViewerAnnotation>> | null = null;

const destroy = () => {
  instance?.destroy();
  instance = null;
};

const render = async () => {
  destroy();
  if (!value.value) return;
  await nextTick();
  if (!value.value || !document.getElementById(containerId)) return;

  instance = createAnnotatedText<ViewerAnnotation>(containerId, { textAdapter: TextLineAdapter() })
    // EVWRIT offsets are 1-based; the repository sends an inclusive end.
    .setAnnotationAdapterParams({ startOffset: 1 })
    .setRenderParams({ renderFn: (a: ViewerAnnotation) => a.target } as never)
    .setStyleParams({ styleFn: styleFor } as never)
    .setText(value.value.text)
    .setAnnotations(visibleAnnotations.value);

  instance.on('click', (event: unknown) => {
    const e = event as { data?: { annotation?: ViewerAnnotation }; annotation?: ViewerAnnotation };
    selected.value = e.data?.annotation ?? e.annotation ?? null;
    annotationLayers.selectedKey = selected.value?.id ?? null;
  });
};

// ?annotation=<kind>:<id> (link from an annotation list, issue #6): select that annotation once per text and
// scroll it into view; the shared selectedKey also rings and scrolls its card in AnnotationContextList.
let focused = '';
const focusKey = () => {
  const key = route.query.annotation;
  if (typeof key !== 'string' || focused === `${textId.value}|${key}`) return undefined;
  return value.value?.annotations.some((a) => a.id === key) ? key : undefined;
};
const focusAnnotation = async (key: string) => {
  focused = `${textId.value}|${key}`;
  annotationLayers.selectedKey = key;
  await nextTick();
  await new Promise(requestAnimationFrame); // after the card list scrolled, so the text span wins
  instance?.selectAnnotations([key]).scrollToAnnotation(key);
};

watch(
  value,
  (value) => {
    for (const t of types.value) if (!(t.label in visible)) visible[t.label] = true;
    selected.value = value?.annotations.find((a) => a.id === annotationLayers.selectedKey) ?? null;
    const key = focusKey();
    if (key) visible[key.split(':')[0]] = true;
    if (value) render().then(() => key && focusAnnotation(key));
  },
  { immediate: true },
);

watch(visibleAnnotations, (annotations) => instance?.setAnnotations(annotations));
watch(() => annotationLayers.selectedKey, (key) => {
  selected.value = value.value?.annotations.find((a) => a.id === key) ?? null;
  instance?.selectAnnotations(selected.value ? [selected.value.id] : []);
});

onBeforeUnmount(destroy);
</script>

<style scoped>
.annotation-layer-controls { position: sticky; inset-block-start: 0; z-index: 2; background: var(--color-base-100, white); padding-block: .5rem; }
.annotation-layer-controls label { min-block-size: 2.5rem; }
</style>
