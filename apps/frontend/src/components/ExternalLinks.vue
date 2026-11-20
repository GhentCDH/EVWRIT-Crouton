<template>
  <div v-if="links.length" class="flex flex-wrap items-center gap-2 text-sm">
    <span class="opacity-60">Links:</span>
    <a v-for="l in links" :key="l.href" class="link link-primary" :href="l.href" target="_blank" rel="noopener">{{ l.label }} ↗</a>
  </div>
</template>

<script setup lang="ts">
// External links for the record this form belongs to (task 11.5): Trismegistos / papyri.info by TM id,
// and the public EVWRIT text page (base URL from the backend: EVWRIT_PUBLIC_URL, default QAS).
import { useApi } from '@ghentcdh/crouton-vue';
import { useFormContext } from 'vee-validate';
import { computed, ref, type PropType } from 'vue';

const props = defineProps({
  kind: { type: String as PropType<'text' | 'person' | 'place'>, required: true },
});

let configPromise: Promise<{ publicTextUrl?: string }> | null = null;
const api = useApi();
const publicTextUrl = ref('');
configPromise ??= api.get('/evwrit/config').then((r) => r.data ?? {}).catch(() => ({}));
void configPromise.then((c) => { publicTextUrl.value = c.publicTextUrl ?? ''; });

const form = useFormContext();
const values = computed(() => (form?.values ?? {}) as Record<string, unknown>);

const links = computed(() => {
  const tm = values.value['tmId'];
  const id = values.value['id'];
  const out: { label: string; href: string }[] = [];
  const hasTm = tm != null && tm !== '';
  if (props.kind === 'text') {
    if (hasTm) {
      out.push({ label: `Trismegistos ${tm}`, href: `https://www.trismegistos.org/text/${tm}` });
      out.push({ label: 'papyri.info', href: `https://papyri.info/trismegistos/${tm}` });
    }
    if (id != null && publicTextUrl.value) out.push({ label: 'EVWRIT', href: publicTextUrl.value.replace('{id}', String(id)) });
  } else if (hasTm) {
    out.push({ label: `Trismegistos ${tm}`, href: `https://www.trismegistos.org/${props.kind === 'person' ? 'person' : 'place'}/${tm}` });
  }
  return out;
});
</script>
