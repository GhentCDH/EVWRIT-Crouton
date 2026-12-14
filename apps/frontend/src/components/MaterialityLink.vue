<template>
  <div v-if="textId" class="flex flex-wrap items-center gap-2 text-sm">
    <span class="opacity-60">Core fields only.</span>
    <router-link :to="destination" class="link link-primary" @click.prevent="navigate">Full materiality (measurements, layout, recto/verso, …) →</router-link>
  </div>
</template>

<script setup lang="ts">
// Link from the text's Materiality tab to the Materiality page (resource textMateriality on the same record, #17).
// The page's header (WorkspaceHeader materiality) links back via returnTo.
import { computed, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useRecordId } from '../lib/record-id';

const props = defineProps<{ readonly?: boolean }>();
const route = useRoute();
const router = useRouter();
const textId = useRecordId();

const destination = computed(() => ({
  path: '/crouton/textMateriality',
  query: { id: textId.value, event: props.readonly ? 'view' : 'update', returnTo: route.fullPath },
}));

const navigate = async (e: MouseEvent) => {
  if (props.readonly) {
    // Dismiss only this native read-only view (same as WorkspaceHeader).
    const dialog = (e.currentTarget as HTMLElement | null)?.closest('dialog, [role="dialog"]');
    dialog?.querySelector<HTMLButtonElement>('button[aria-label="Close"], button[title="Close"]')?.click();
    await nextTick();
  }
  await router.push(destination.value);
};
</script>
