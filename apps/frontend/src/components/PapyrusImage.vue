<template>
  <div class="papyrus flex flex-col gap-2">
    <div v-if="!papyrus" class="text-sm italic opacity-60">No papyrus data.</div>
    <div v-else-if="!papyrus.images.length" class="text-sm italic opacity-60">No images linked to this text (add them under Images &amp; links).</div>
    <template v-else>
      <!-- thumbnails -->
      <div v-if="papyrus.images.length > 1" class="flex gap-2 overflow-x-auto">
        <button
          v-for="(img, i) in papyrus.images" :key="img.imageId" type="button"
          class="h-16 w-16 shrink-0 overflow-hidden rounded border-2"
          :class="i === current ? 'border-primary' : 'border-base-300'"
          :aria-label="`Show ${img.filename}`" :aria-pressed="i === current" :title="img.filename" @click="select(i)"
        >
          <img :src="src(img)" :alt="img.filename" class="h-full w-full object-cover" loading="lazy">
        </button>
      </div>

      <!-- viewer -->
      <div class="flex flex-wrap items-center gap-1 text-xs">
        <span class="truncate font-mono opacity-70">{{ image?.filename }}</span>
        <span class="grow" />
        <button type="button" class="btn btn-xs" aria-label="Zoom out" title="Zoom out" @click="zoomBy(1 / 1.25)">−</button>
        <span class="w-12 text-center">{{ Math.round(scale * 100) }}%</span>
        <button type="button" class="btn btn-xs" aria-label="Zoom in" title="Zoom in" @click="zoomBy(1.25)">+</button>
        <button type="button" class="btn btn-xs" @click="fit">Fit</button>
        <button type="button" class="btn btn-xs" @click="actual">100%</button>
        <a v-if="image" class="btn btn-xs" :href="src(image)" target="_blank" rel="noopener">Open</a>
      </div>
      <div
        ref="frame"
        tabindex="0"
        role="region"
        aria-label="Papyrus image. Use arrow keys to pan, plus and minus to zoom, Home to fit."
        @keydown="onKeydown"
        class="relative overflow-hidden rounded border border-base-300 bg-base-200"
        :style="{ height: `${frameHeight}px`, cursor: dragging ? 'grabbing' : 'grab' }"
        @wheel.prevent="onWheel" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointerleave="onUp"
        @dblclick="fit"
      >
        <img
          v-if="image" ref="img" :src="src(image)" :alt="image.filename" draggable="false"
          class="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left select-none"
          :style="{ transform: `translate(${tx}px, ${ty}px) scale(${scale})` }"
          @load="onLoad" @error="loadError = 'Image not available from the media server'"
        >
        <div v-if="loadError" class="absolute inset-0 flex items-center justify-center text-sm text-error">{{ loadError }}</div>
      </div>

      <!-- measurements (FileMaker "Measurements" + Copy) -->
      <details v-if="showMeasurements" class="rounded border border-base-300 p-2 text-sm" :open="hasImageMeasurements">
        <summary class="cursor-pointer font-semibold">Measurements (cm)</summary>
        <div class="overflow-x-auto"><table class="table table-xs mt-1">
          <caption class="sr-only">Image and text measurements in centimetres</caption>
          <thead><tr><th /><th scope="col" v-for="f in FIELDS" :key="f.key">{{ f.label }}</th></tr></thead>
          <tbody>
            <tr><th scope="row">Image</th><td v-for="f in FIELDS" :key="f.key">{{ fmt(image?.[f.key]) }}</td></tr>
            <tr><th scope="row">Text</th><td v-for="f in FIELDS" :key="f.key">{{ fmt(textDims?.[f.key]) }}</td></tr>
          </tbody>
        </table></div>
        <div class="mt-1 flex items-center gap-2 text-xs">
          <span v-if="image?.lineHeight != null">line height {{ fmt(image.lineHeight) }}</span>
          <span v-if="image?.pxPerCm != null">· {{ fmt(image.pxPerCm) }} px/cm</span>
          <span class="grow" />
          <span role="status" v-if="copyMessage" :class="copyError ? 'text-error' : 'text-success'">{{ copyMessage }}</span>
          <button v-if="!readonly" type="button" class="btn btn-xs btn-primary" :disabled="!hasImageMeasurements || copying" @click="copyToText">
            Review measurements
          </button>
        </div>
      </details>
      <div v-if="image?.source || image?.copyright" class="text-xs opacity-60 [overflow-wrap:anywhere]">{{ [image.source, image.copyright].filter(Boolean).join(' · ') }}</div>
    </template>
  </div>
</template>

<script setup lang="ts">
// Papyrus view (task 11.1/11.2): the text's images with zoom/pan and the image measurements, which can be
// copied onto the text (FileMaker Materiality "Copy"). Images come through the backend proxy
// /api/evwrit/media/image/:imageId (the media secret never reaches the browser).
import { useApi } from '@ghentcdh/crouton-vue';
import { computed, nextTick, ref, watch, type PropType } from 'vue';
import { useEditModal } from '../lib/edit-modal';

type Dims = {
  width: number | null; height: number | null; marginTop: number | null; marginBottom: number | null;
  marginLeft: number | null; marginRight: number | null; interlinearSpace: number | null;
};
type Img = Dims & { imageId: number; filename: string; lineHeight: number | null; pxPerCm: number | null; source: string | null; copyright: string | null };
export type Papyrus = { textId: number; text: Dims | null; images: Img[] };

const props = defineProps({
  modelValue: { type: Object as PropType<Papyrus | null>, default: null },
  height: { type: Number, default: 520 },
  showMeasurements: { type: Boolean, default: true },
  readonly: { type: Boolean, default: false },
});
const emit = defineEmits<{ (e: 'copied', dims: Dims): void }>();

const FIELDS: { key: keyof Dims; label: string }[] = [
  { key: 'height', label: 'Height' }, { key: 'width', label: 'Width' },
  { key: 'marginTop', label: 'MT' }, { key: 'marginLeft', label: 'ML' },
  { key: 'marginBottom', label: 'MB' }, { key: 'marginRight', label: 'MR' },
  { key: 'interlinearSpace', label: 'Interlinear' },
];

const api = useApi();
const openEdit = useEditModal();
const papyrus = computed(() => props.modelValue);
const textDims = ref<Dims | null>(null);
watch(papyrus, (p) => { textDims.value = p?.text ? { ...p.text } : null; }, { immediate: true });

const current = ref(0);
const image = computed<Img | undefined>(() => papyrus.value?.images[current.value]);
const hasImageMeasurements = computed(() => !!image.value && FIELDS.some((f) => image.value?.[f.key] != null));

const apiBase = (api.defaults?.baseURL ?? '/api').replace(/\/+$/, '');
const src = (img: Img) => `${apiBase}/evwrit/media/image/${img.imageId}`;
const fmt = (v: unknown) => (v == null ? '–' : String(Math.round(Number(v) * 100) / 100));

// zoom / pan
const frame = ref<HTMLDivElement | null>(null);
const img = ref<HTMLImageElement | null>(null);
const scale = ref(1);
const tx = ref(0);
const ty = ref(0);
const loadError = ref('');
// frame follows the image's aspect ratio (wide papyri need less height), capped by the `height` prop
const frameHeight = ref(props.height);
const fit = () => {
  const f = frame.value; const i = img.value;
  if (!f || !i || !i.naturalWidth) return;
  scale.value = Math.min(f.clientWidth / i.naturalWidth, f.clientHeight / i.naturalHeight);
  tx.value = (f.clientWidth - i.naturalWidth * scale.value) / 2;
  ty.value = (f.clientHeight - i.naturalHeight * scale.value) / 2;
};
const actual = () => { scale.value = 1; tx.value = 0; ty.value = 0; };
const zoomAt = (factor: number, cx: number, cy: number) => {
  const next = Math.min(8, Math.max(0.05, scale.value * factor));
  const k = next / scale.value;
  tx.value = cx - (cx - tx.value) * k;
  ty.value = cy - (cy - ty.value) * k;
  scale.value = next;
};
const zoomBy = (factor: number) => {
  const f = frame.value;
  zoomAt(factor, (f?.clientWidth ?? 0) / 2, (f?.clientHeight ?? 0) / 2);
};
const onKeydown = (e: KeyboardEvent) => {
  const moves: Record<string, [number, number]> = { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] };
  if (moves[e.key]) { e.preventDefault(); tx.value += moves[e.key][0]; ty.value += moves[e.key][1]; }
  else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.25); }
  else if (e.key === '-') { e.preventDefault(); zoomBy(1 / 1.25); }
  else if (e.key === 'Home') { e.preventDefault(); fit(); }
};
const onWheel = (e: WheelEvent) => {
  const r = frame.value?.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - (r?.left ?? 0), e.clientY - (r?.top ?? 0));
};
const dragging = ref(false);
let last = { x: 0, y: 0 };
const onDown = (e: PointerEvent) => { dragging.value = true; last = { x: e.clientX, y: e.clientY }; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); };
const onMove = (e: PointerEvent) => {
  if (!dragging.value) return;
  tx.value += e.clientX - last.x; ty.value += e.clientY - last.y;
  last = { x: e.clientX, y: e.clientY };
};
const onUp = () => { dragging.value = false; };
const onLoad = () => {
  loadError.value = '';
  const f = frame.value; const i = img.value;
  if (f && i?.naturalWidth) frameHeight.value = Math.round(Math.min(props.height, Math.max(220, (f.clientWidth * i.naturalHeight) / i.naturalWidth)));
  void nextTick(fit);
};
const select = (i: number) => { current.value = i; loadError.value = ''; };
watch(() => papyrus.value?.textId, () => { current.value = 0; });

// copy image measurements onto the text
const copying = ref(false);
const copyMessage = ref('');
const copyError = ref(false);
const copyToText = async () => {
  const p = papyrus.value; const i = image.value;
  if (!p || !i) return;
  const body = Object.fromEntries(FIELDS.filter((f) => i[f.key] != null).map((f) => [f.key, i[f.key]]));
  copying.value = true; copyMessage.value = ''; copyError.value = false;
  try {
    const changes = FIELDS.filter((f) => f.key in body)
      .map((f) => `${f.label}: ${fmt(textDims.value?.[f.key])} → ${fmt(body[f.key])} cm`).join('\n');
    const saved = await openEdit('text', p.textId, {
      title: `Review measurements · EVWRIT ${p.textId}`,
      context: `Copy measurements from ${i.filename} to text EVWRIT ${p.textId}.\n${changes}\nOnly the measurements below will be saved. Other text fields are unchanged.`,
      initialData: body,
      fields: Object.keys(body),
    }) as (Partial<Dims> & { error?: string }) | null;
    if (!saved) return;
    if (saved.error) throw new Error(saved.error);
    const savedDims = Object.fromEntries(Object.keys(body).map((key) => [key, key in saved ? saved[key as keyof Dims] : body[key]]));
    textDims.value = { ...(textDims.value ?? ({} as Dims)), ...savedDims } as Dims;
    copyMessage.value = 'Measurements saved. Reopen the text before editing its materiality fields.';
    emit('copied', textDims.value);
  } catch (e) {
    copyError.value = true;
    copyMessage.value = `Copy failed: ${String((e as { message?: string })?.message ?? e)}`;
  } finally {
    copying.value = false;
  }
};
</script>
