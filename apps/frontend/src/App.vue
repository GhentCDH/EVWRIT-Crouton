<template>
  <div ref="appRoot" class="h-screen overflow-auto">
    <a href="#workspace-content" class="skip-link" @click.prevent="skipToContent">Skip to content</a>
    <router-view :key="String(route.params.formId ?? 'admin')" />
    <ModalWrapper />
    <Notifications />
  </div>
</template>

<script setup lang="ts">
import { ModalWrapper, Notifications } from '@ghentcdh/crouton-vue';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

const appRoot = ref<HTMLElement>();
const route = useRoute();
const initialized = new WeakSet<HTMLDetailsElement>();
const initializedPanels = new WeakSet<HTMLElement>();
const cleanups: (() => void)[] = [];
let observer: MutationObserver | undefined;
let frame = 0;

// Crouton 0.1 renders all sidebar groups with `open` and exposes no expansion option.
// Enhance those native details elements rather than replacing its navigation or router.
const enhanceNavigation = () => {
  const root = appRoot.value;
  if (!root) return;
  root.querySelectorAll<HTMLElement>('aside, [role="complementary"]').forEach((panel) => {
    if (initializedPanels.has(panel)) return;
    initializedPanels.add(panel);
    if (matchMedia('(max-width: 767px)').matches) {
      panel.querySelector<HTMLButtonElement>('button[aria-label="Collapse left panel"]')?.click();
    }
  });
  root.querySelectorAll<HTMLDetailsElement>('aside details, [role="complementary"] details').forEach((details) => {
    if (initialized.has(details)) return;
    initialized.add(details);
    const label = details.querySelector('summary')?.textContent?.trim() || '';
    const key = `evwrit.sidebar.${label}`;
    let stored: string | null = null;
    try { stored = localStorage.getItem(key); } catch { /* Private storage may be unavailable. */ }
    details.open = stored === null ? !label.startsWith('Admin') : stored === 'open';
    const persist = () => {
      try { localStorage.setItem(key, details.open ? 'open' : 'closed'); } catch { /* Navigation still works. */ }
    };
    details.addEventListener('toggle', persist);
    cleanups.push(() => details.removeEventListener('toggle', persist));
  });
  const content = root.querySelector<HTMLElement>('main .max-w-screen-xl');
  if (content) {
    content.id = 'workspace-content';
    content.tabIndex = -1;
  }
  // Native lookup controls use the storage key as aria-label in Crouton 0.1.
  // Associate them with their existing visible legend without replacing the control.
  root.querySelectorAll<HTMLElement>('fieldset').forEach((fieldset, index) => {
    const legend = fieldset.querySelector<HTMLElement>('legend');
    if (!legend?.textContent?.trim()) return;
    if (!legend.id) legend.id = `evwrit-field-label-${index}-${crypto.randomUUID()}`;
    fieldset.querySelectorAll<HTMLElement>('[role="combobox"], textarea').forEach((input) => {
      input.setAttribute('aria-labelledby', legend.id);
    });
  });
  const title = root.querySelector('.workspace-header h1')?.textContent?.trim();
  document.title = title ? `${title} | EVWRIT admin` : 'EVWRIT admin';
  if (route.params.formId === 'text' || route.params.formId === 'annotatedText') {
    content?.querySelectorAll<HTMLInputElement>('input[placeholder="Search..."]').forEach((input) => {
      input.placeholder = 'Search texts by title';
      input.setAttribute('aria-label', 'Search texts by title');
      input.autocapitalize = 'none';
      input.spellcheck = false;
    });
  }
};
const scheduleEnhancement = () => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(enhanceNavigation);
};
const skipToContent = () => {
  const content = appRoot.value?.querySelector<HTMLElement>('#workspace-content');
  content?.focus();
  content?.scrollIntoView({ block: 'start' });
};
onMounted(() => {
  enhanceNavigation();
  observer = new MutationObserver(scheduleEnhancement);
  if (appRoot.value) observer.observe(appRoot.value, { childList: true, subtree: true });
});
watch(() => route.fullPath, async () => { await nextTick(); scheduleEnhancement(); });
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
  cleanups.forEach((cleanup) => cleanup());
});
</script>
