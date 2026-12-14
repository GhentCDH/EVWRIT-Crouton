<template>
  <header ref="header" :data-workbench="workbench ? 'true' : undefined" class="workspace-header">
    <div class="workspace-heading-row">
      <div>
        <p class="workspace-eyebrow">{{ workbench ? 'Annotation workbench' : materiality ? 'Materiality' : 'Text workspace' }}</p>
        <h1 tabindex="-1">{{ values.title || 'New text' }}</h1>
        <p class="workspace-identity">
          <span v-if="textId">EVWRIT {{ textId }}</span>
          <span v-if="values.tmId">TM {{ values.tmId }}</span>
          <span v-if="revision">Revision: {{ revision }}</span>
        </p>
      </div>
      <router-link v-if="textId" :to="destination" @click.prevent="navigate" class="btn btn-outline btn-sm">
        {{ workbench || materiality ? 'Return to text' : 'Open annotation workbench' }}
      </router-link>
    </div>
    <p v-if="!workbench && !readonly" class="workspace-save-note">Save changes applies to this record. Related records are saved separately in their own forms.</p>
  </header>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useFormContext } from 'vee-validate';
import { useRoute, useRouter } from 'vue-router';
import { useRecordId } from '../lib/record-id';

// materiality: header of the Materiality page (#17), a second resource on the same text record
const props = defineProps<{ workbench?: boolean; materiality?: boolean; readonly?: boolean }>();
const form = useFormContext();
const route = useRoute();
const router = useRouter();
const textId = useRecordId();
const header = ref<HTMLElement>();
const values = computed(() => (form?.values ?? {}) as Record<string, unknown>);
const revision = computed(() => {
  const relation = values.value.revisionStatusRef as { name?: string } | undefined;
  return relation?.name || values.value.revisionStatus || '';
});
const destination = computed(() => {
  if (props.workbench || props.materiality) {
    const back = route.query.returnTo;
    if (typeof back === 'string' && back.startsWith('/crouton/text?')) return back;
    return { path: '/crouton/text', query: { id: textId.value, event: props.materiality && !props.readonly ? 'update' : 'view' } };
  }
  return { path: '/crouton/annotatedText', query: { id: textId.value, event: 'update', returnTo: route.fullPath } };
});

const navigate = async () => {
  const target = destination.value;
  if (props.readonly) {
    // Dismiss only this native read-only view; do not close any parent edit dialog.
    const dialog = header.value?.closest('dialog, [role="dialog"]');
    dialog?.querySelector<HTMLButtonElement>('button[aria-label="Close"], button[title="Close"]')?.click();
    await nextTick();
  }
  await router.push(target);
};

onMounted(async () => {
  await nextTick();
  // Crouton wraps each registered layout component in a grid cell; make that cell sticky,
  // leaving its native form, validation and save controls untouched.
  header.value?.parentElement?.classList.add('workspace-header-host');
});
</script>
