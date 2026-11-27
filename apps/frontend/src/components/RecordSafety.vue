<template>
  <div ref="root" class="record-safety">
    <p v-if="scope?.saving" role="status">Saving changes…</p>
    <p v-else-if="scope && !scope.saved && dirty" role="status" class="text-sm">Unsaved changes</p>
    <p v-if="scope?.error" data-workflow-message tabindex="-1" role="alert" class="alert alert-error">{{ scope.error }}</p>
    <div v-if="messages.length" class="text-sm" role="status">
      <button type="button" class="btn btn-outline btn-sm" @click="reviewErrors">Review {{ messages.length }} field {{ messages.length === 1 ? 'error' : 'errors' }}</button>
      <ul v-if="reviewing"><li v-for="message in messages" :key="message">{{ message }}</li></ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useFormContext } from 'vee-validate';
import { useRouter } from 'vue-router';
import { editScopes, confirmDiscard, type EditScope } from '../lib/workflow-safety';
const form = useFormContext();
const router = useRouter();
const root = ref<HTMLElement>();
const id = useId();
const reviewing = ref(false);
const dirty = computed(() => !!form?.meta.value.dirty);
const scope = computed(() => editScopes.get(id));
const messages = computed(() => Object.values(form?.errors.value || {}).filter(Boolean) as string[]);
let removeGuard: (() => void) | undefined;
let element: HTMLElement | null = null;
watch(() => scope.value?.saving, (saving) => { if (element) element.inert = !!saving; });
const beforeUnload = (event: BeforeUnloadEvent) => {
  if (!scope.value?.saved && dirty.value) { event.preventDefault(); event.returnValue = ''; }
};
const captureClick = (event: MouseEvent) => {
  const button = (event.target as HTMLElement)?.closest('button');
  if (!button || !element?.contains(button)) return;
  // Nested child dialogs own their own cancellation state.
  if (button.closest('dialog') !== element.closest('dialog')) return;
  const label = button.getAttribute('aria-label') || button.textContent?.trim() || '';
  if (scope.value?.saving) { event.preventDefault(); event.stopImmediatePropagation(); return; }
  const back = button.closest('.crouton-form > div:first-child') && !button.textContent?.trim();
  if ((/^(Cancel|Close)$/i.test(label) || back) && dirty.value && !scope.value?.saved) {
    if (!window.confirm('Discard unsaved changes to this record? Related records already saved will be kept.')) {
      event.preventDefault(); event.stopImmediatePropagation();
    } else if (scope.value) scope.value.saved = true;
  }
};
const captureEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !element?.closest('dialog')) return;
  if (scope.value?.saving || (!scope.value?.saved && dirty.value && !window.confirm('Discard unsaved changes to this record?'))) {
    event.preventDefault(); event.stopImmediatePropagation();
  } else if (scope.value) scope.value.saved = true;
};
const reviewErrors = async () => {
  reviewing.value = true;
  await form?.validate();
  await nextTick();
  if (!element) return;
  // Reveal native collapses so hidden invalid controls can be reached.
  element.querySelectorAll<HTMLInputElement>('.collapse > input[type="checkbox"]').forEach((input) => { if (!input.checked) input.click(); });
  element.querySelectorAll<HTMLDetailsElement>('details').forEach((details) => { details.open = true; });
  // Controls in an inactive tab are hidden: open the first tab that reports an error.
  element.querySelector<HTMLButtonElement>('[role="tab"].text-error')?.click();
  await nextTick();
  // crouton 0.2 marks control wrappers with data-control-id="<field>"; fall back to that when no control is aria-invalid.
  const firstError = Object.keys(form?.errors.value || {})[0];
  const byId = firstError ? element.querySelector<HTMLElement>(`[data-control-id="${CSS.escape(firstError)}"] :is(input, textarea, select, button)`) : null;
  (element.querySelector<HTMLElement>('[aria-invalid="true"], :user-invalid') ?? byId)?.focus();
};
watch(() => form?.values, () => { if (scope.value && !scope.value.saving) scope.value.saved = false; }, { deep: true });
onMounted(() => {
  element = root.value?.closest<HTMLElement>('dialog, .crouton-form') || root.value?.closest('form') || null;
  if (!element) return;
  editScopes.set(id, { element, dirty: () => dirty.value, saved: false, saving: false, error: '' } as EditScope);
  element.addEventListener('click', captureClick, true);
  element.addEventListener('keydown', captureEscape, true);
  window.addEventListener('beforeunload', beforeUnload);
  removeGuard = router.beforeEach(() => {
    if (!element?.isConnected || scope.value?.saved || !dirty.value) return true;
    if (scope.value?.saving) return false;
    if (!confirmDiscard()) return false;
    for (const s of editScopes.values()) s.saved = true;
    return true;
  });
});
onBeforeUnmount(() => {
  element?.removeEventListener('click', captureClick, true);
  element?.removeEventListener('keydown', captureEscape, true);
  if (element) element.inert = false;
  window.removeEventListener('beforeunload', beforeUnload);
  removeGuard?.(); editScopes.delete(id);
});
</script>
