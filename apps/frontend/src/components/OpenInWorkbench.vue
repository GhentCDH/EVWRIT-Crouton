<template>
  <!-- link first: crouton truncates the cell, so a long selected text must not push it out of view -->
  <span class="open-in-workbench flex items-center gap-2">
    <a
      v-if="target"
      :href="router.resolve(target).href"
      class="btn btn-outline btn-primary btn-xs shrink-0"
      aria-label="Open in workbench"
      :title="`Open ${label ? `“${label.trim()}”` : 'this annotation'} in the annotation workbench`"
      @click.stop.prevent="router.push(target)"
    >Workbench</a>
    <span class="min-w-0 truncate">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
// Table cell for annotation lists: the selected text plus an in-app link to the workbench with this annotation
// highlighted (issue #6, reused by #16). Wired by tools/crouton-codemod.mjs (--layouts) on the `textSelection`
// table item with options { customComponent: 'OpenInWorkbench' }. Kind and id come from the list's route and the
// row's `id` alias (withIdAlias hook). Replace with a rowActions link once CROUTON-ISSUES #15 is fixed upstream.
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { ANNOTATION_KINDS, annotationResourceOf, listUrl, workbenchLocation } from '../lib/workbench-link';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  data?: Record<string, unknown>;
  value?: unknown;
  column?: Record<string, unknown>;
  options?: Record<string, unknown>;
}>();

const route = useRoute();
const router = useRouter();

const selection = computed(() => (props.data?.textSelection ?? props.value) as { text?: string; textId?: number } | null | undefined);
const label = computed(() => selection.value?.text ?? '');
const target = computed(() => {
  const resource = annotationResourceOf(route.path);
  const kind = resource && ANNOTATION_KINDS[resource];
  const id = props.data?.id ?? (resource ? props.data?.[`${resource}Id`] : undefined);
  const textId = selection.value?.textId;
  if (!kind || id == null || textId == null) return null;
  return workbenchLocation(textId, kind, id as number, listUrl(route));
});
</script>
