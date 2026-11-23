<template>
  <div ref="root" @keydown.capture="guardEscape" @cancel.capture="guardCancel">
    <FormModal
      :data="initialData" :schema="schema" :ui-schema="uiSchema" :http="api"
      :modal-title="title" modal-size="lg" :auto-save="false" :on-close="noop"
      :save-label="creating ? 'Create' : 'Save changes'" :unique-check="uniqueCheck"
      @close-modal="finish"
    >
      <template #content-before>
        <p v-if="context" class="mb-4 whitespace-pre-wrap rounded border border-base-300 p-3 text-sm">{{ context }}</p>
        <p class="mb-2 text-sm">This form saves this record only. Related records are saved separately.</p>
        <p v-if="pending" role="status">Saving changes…</p>
        <p v-if="error" role="alert" tabindex="-1" class="alert alert-error">{{ error }}</p>
      </template>
    </FormModal>
  </div>
</template>
<script setup lang="ts">
import { FormModal, useApi, resourceApi, type ResourceDefinition } from '@ghentcdh/crouton-vue';
import { nextTick, ref, watch } from 'vue';
import { editScopes, saveError } from '../lib/workflow-safety';
const props = defineProps<{
  definition: ResourceDefinition; initialData: Record<string, unknown>; record: Record<string, unknown>;
  schema: Record<string, unknown>; uiSchema: Record<string, unknown>; title: string;
  context?: string; recordId?: string; fields?: string[]; creating?: boolean;
}>();
const emit = defineEmits<{ closeModal: [unknown | null] }>();
const api = useApi();
const resource = resourceApi(props.definition);
const root = ref<HTMLElement>();
const pending = ref(false);
const error = ref('');
watch(pending, (value) => { const dialog = root.value?.querySelector('dialog'); if (dialog) dialog.inert = value; }, { flush: 'sync' });
const noop = () => {};
const uniqueCheck = (field: string, value: string, _id?: string, scope?: Record<string, unknown>) => resource.checkUnique(field, value, props.recordId, scope);
// Escape reaches us as a keydown (bubbling from a focused field) and/or as the native <dialog>
// `cancel` event (also when the dialog is inert, where keydown never reaches the wrapper).
// `cancel` does not bubble, but a capturing listener on an ancestor still sees it.
// Each Escape is confirmed only once: the keydown sets `escapeHandled` for the cancel that follows.
let escapeHandled = false;
const allowDismiss = (): boolean => {
  if (pending.value) return false;
  const scopes = [...editScopes.values()].filter((s) => root.value?.contains(s.element));
  if (scopes.some((s) => !s.saved && s.dirty()) && !window.confirm('Discard unsaved changes to this record?')) return false;
  for (const scope of scopes) scope.saved = true;
  return true;
};
const block = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
const guardEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return;
  const ok = allowDismiss();
  escapeHandled = true; setTimeout(() => { escapeHandled = false; });
  if (!ok) block(event);
};
const guardCancel = (event: Event) => {
  if (event.target !== root.value?.querySelector('dialog')) return;
  if (pending.value) { block(event); return; }
  if (escapeHandled) return; // the keydown guard already asked (and blocked if needed)
  if (!allowDismiss()) block(event);
};
const finish = async (result: { valid?: boolean; data?: Record<string, unknown> } | null) => {
  if (pending.value) return;
  if (!result?.valid) { emit('closeModal', null); return; }
  pending.value = true; error.value = '';
  try {
    const allowed = props.fields ?? Object.keys((props.schema.properties ?? {}) as object);
    const data = result.data ?? {};
    const body = Object.fromEntries(allowed.filter((key) => key in data || props.record[key] != null)
      .map((key) => [key, data[key] === undefined ? null : data[key]]));
    const saved = props.creating
      ? await resource.create({ ...props.initialData, ...body })
      : await resource.patch(props.recordId!, body);
    // Native resourceApi reports transport errors through Notifications and returns null.
    if (!saved) throw new Error('Save failed');
    emit('closeModal', saved);
  } catch (e) {
    error.value = saveError(e);
    // Leave the inert state first: focus() is ignored inside an inert dialog.
    pending.value = false;
    await nextTick(); root.value?.querySelector<HTMLElement>('[role="alert"]')?.focus();
  } finally { pending.value = false; }
};
</script>
