<template>
  <div class="annotated-text-viewer flex flex-col gap-3">
    <div v-if="!modelValue" class="text-sm opacity-60">No text loaded.</div>

    <template v-else>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Annotation types">
        <label
          v-for="type in types"
          :key="type.label"
          class="flex cursor-pointer items-center gap-2 rounded border border-base-300 px-2 py-1 text-sm"
          :class="{ 'opacity-40': !visible[type.label] }"
        >
          <input v-model="visible[type.label]" type="checkbox" class="checkbox checkbox-xs" />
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
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';

import { AnnotatedTextViewerProperties, type ViewerAnnotation } from './AnnotatedTextViewer.properties';

const props = defineProps(AnnotatedTextViewerProperties);

// Colours follow the annotated-text EVWRIT demo palette.
const COLORS: Record<string, string> = {
  orthography: '#f58231',
  typography: '#e61919',
  morpho_syntactical: '#18aa2a',
  morphology: '#911eb4',
  lexis: '#f032e6',
  language: '#1e64c8',
  handshift: '#9e2a2b',
  gts: '#6a4c93',
  gtsa: '#bb4430',
  lts: '#335c67',
  ltsa: '#0f8b8d',
};

const NAMES: Record<string, string> = {
  orthography: 'Orthography',
  typography: 'Typography',
  morpho_syntactical: 'Morpho-syntax',
  morphology: 'Morphology',
  lexis: 'Lexis',
  language: 'Language',
  handshift: 'Handshift',
  gts: 'Generic structure',
  gtsa: 'Generic structure annotation',
  lts: 'Layout structure',
  ltsa: 'Layout structure annotation',
};

const colorOf = (label: string) => COLORS[label] ?? '#666666';
const nameOf = (label: string) => NAMES[label] ?? label;

const containerId = `annotated-text-${Math.random().toString(36).slice(2, 10)}`;
const visible = reactive<Record<string, boolean>>({});
const selected = ref<ViewerAnnotation | null>(null);

const types = computed(() => {
  const counts = new Map<string, number>();
  for (const a of props.modelValue?.annotations ?? []) counts.set(a.label, (counts.get(a.label) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count }));
});

const visibleAnnotations = computed(() =>
  (props.modelValue?.annotations ?? []).filter((a) => visible[a.label] !== false),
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
  if (!props.modelValue) return;
  await nextTick();
  if (!document.getElementById(containerId)) return;

  instance = createAnnotatedText<ViewerAnnotation>(containerId, { textAdapter: TextLineAdapter() })
    // EVWRIT offsets are 1-based; the repository sends an inclusive end.
    .setAnnotationAdapterParams({ startOffset: 1 })
    .setRenderParams({ renderFn: (a: ViewerAnnotation) => a.target } as never)
    .setStyleParams({ styleFn: styleFor } as never)
    .setText(props.modelValue.text)
    .setAnnotations(visibleAnnotations.value);

  instance.on('click', (event: unknown) => {
    const e = event as { data?: { annotation?: ViewerAnnotation }; annotation?: ViewerAnnotation };
    selected.value = e.data?.annotation ?? e.annotation ?? null;
  });
};

watch(
  () => props.modelValue,
  (value) => {
    for (const t of types.value) if (!(t.label in visible)) visible[t.label] = true;
    selected.value = null;
    if (value) render();
  },
  { immediate: true },
);

watch(visibleAnnotations, (annotations) => instance?.setAnnotations(annotations));

onBeforeUnmount(destroy);
</script>
