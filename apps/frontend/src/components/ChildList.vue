<template>
  <div class="child-list my-2">
    <div class="mb-2 flex items-center justify-between">
      <h3 class="text-base font-semibold">{{ title }}</h3>
      <button v-if="!readonly && parentId && canAdd" type="button" class="btn btn-primary btn-sm" @click="add">+ Add</button>
      <span v-else-if="!readonly && parentId && hint" class="text-xs opacity-60">{{ hint }}</span>
    </div>
    <div v-if="!parentId" class="text-sm italic opacity-60">Save the record first to add {{ title.toLowerCase() }}.</div>
    <div v-else-if="error" class="alert alert-error text-sm">{{ error }}</div>
    <table v-else class="table table-sm w-full">
      <caption class="sr-only">{{ title }}</caption>
      <thead>
        <tr>
          <th v-for="c in columns" :key="c.field" scope="col">{{ c.label }}</th>
          <th class="w-24" scope="col"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading"><td :colspan="columns.length + 1" class="opacity-60">Loading…</td></tr>
        <tr v-else-if="!rows.length"><td :colspan="columns.length + 1" class="opacity-60">No records</td></tr>
        <tr v-for="r in rows" :key="rowId(r)" class="hover">
          <td v-for="c in columns" :key="c.field">
            <button v-if="c.open" type="button" class="link link-hover text-left" @click="openRelated(c.open, r)">{{ show(r, c.field) }}</button>
            <span v-else>{{ show(r, c.field) }}</span>
          </td>
          <td class="whitespace-nowrap text-right">
            <button v-if="readonly" type="button" class="btn btn-ghost btn-xs" :aria-label="`View ${title} ${rowId(r)}`" @click="view(props.child, rowId(r))">View</button>
            <button v-else type="button" class="btn btn-ghost btn-xs" :aria-label="`Edit ${title} ${rowId(r)}`" @click="edit(r)">Edit</button>
            <button v-if="!readonly && canDelete" type="button" class="btn btn-ghost btn-xs text-error" title="Delete" @click="remove(r)">Delete</button>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-if="message" class="mt-1 text-sm text-error">{{ message }}</div>
  </div>
</template>

<script setup lang="ts">
// Child records of the record this form belongs to, edited in a modal instead of crouton's inline
// sub-resource form. Used for children that have sub-tables of their own (text → levels, level →
// attestations, …): crouton's inline nested forms share the `relation_id/relation_event` URL params at
// every depth, so inner sub-tables replay the outer event (open a create form, or the record with the
// same id in another table) — CROUTON-ISSUES #31. The edit modal uses the child's own top-level form,
// whose sub-tables are correctly scoped.
import { JsonFormModalService, useApi, useCrouton } from '@ghentcdh/crouton-vue';
import { ref, watch, type PropType } from 'vue';

import { useCreateModal, useEditModal } from '../lib/edit-modal';
import { useRecordId } from '../lib/record-id';

export type ChildColumn = {
  field: string; // dotted path in the row, e.g. "ancientPerson.label"
  label: string;
  open?: { resource: string; idField: string }; // make the cell open that record in the edit modal
};

const props = defineProps({
  title: { type: String, required: true },
  parent: { type: String, required: true }, // parent route, e.g. "text"
  child: { type: String, required: true }, // child route / resource, e.g. "level"
  childId: { type: String, required: true }, // child pk field, e.g. "levelId"
  foreignKey: { type: String, required: true }, // child FK to the parent, e.g. "textId"
  columns: { type: Array as PropType<ChildColumn[]>, required: true },
  sort: { type: String, default: '' }, // field to sort by client-side
  // list from another endpoint than /<parent>/<id>/<child> ("{id}" = parent id), e.g. an evwrit summary
  listUrl: { type: String, default: '' },
  // extra fields merged into each row by `childId` from an endpoint returning an array ("{id}" = parent id)
  enrichUrl: { type: String, default: '' },
  canAdd: { type: Boolean, default: true },
  canDelete: { type: Boolean, default: true },
  hint: { type: String, default: '' },
  readonly: { type: Boolean, default: false },
});

const api = useApi();
const crouton = useCrouton();
const openEdit = useEditModal();
const openCreate = useCreateModal();
const parentId = useRecordId();

const rows = ref<Record<string, unknown>[]>([]);
const loading = ref(false);
const error = ref('');
const message = ref('');

const get = (r: Record<string, unknown>, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), r);
const show = (r: Record<string, unknown>, path: string) => {
  const v = get(r, path);
  if (v === true) return '✓';
  if (v === false || v == null) return '';
  return String(v);
};
const rowId = (r: Record<string, unknown>) => String(r[props.childId]);

const reload = async () => {
  error.value = '';
  if (!parentId.value) { rows.value = []; return; }
  loading.value = true;
  try {
    const url = (u: string) => u.replace('{id}', String(parentId.value));
    const res = props.listUrl
      ? await api.get(url(props.listUrl))
      : await api.get(`/${props.parent}/${parentId.value}/${props.child}`, { params: { pageSize: 200 } });
    let data = (res.data?.data ?? res.data ?? []) as Record<string, unknown>[];
    if (props.enrichUrl) {
      const extra = ((await api.get(url(props.enrichUrl))).data ?? []) as Record<string, unknown>[];
      const byId = new Map(extra.map((e) => [String(e[props.childId]), e]));
      data = data.map((r) => ({ ...(byId.get(String(r[props.childId])) ?? {}), ...r }));
    }
    rows.value = props.sort
      ? [...data].sort((a, b) => String(get(a, props.sort) ?? '').localeCompare(String(get(b, props.sort) ?? ''), undefined, { numeric: true }))
      : data;
  } catch (e) {
    error.value = `Could not load ${props.title.toLowerCase()}: ${String(e)}`;
  } finally {
    loading.value = false;
  }
};
watch(parentId, reload, { immediate: true });

const errMsg = (e: unknown) => {
  const m = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return Array.isArray(m) ? m.map((x) => (x as { message?: string })?.message ?? String(x)).join('; ') : (m as string | undefined) ?? String(e);
};

const edit = async (r: Record<string, unknown>) => {
  if (props.readonly) return;
  message.value = '';
  const saved = (await openEdit(props.child, rowId(r))) as { error?: string } | null;
  if (saved?.error) message.value = saved.error;
  else if (saved) await reload();
};

const view = async (resource: string, id: string) => {
  message.value = '';
  try {
    const def = await crouton.getFormDefById(resource);
    const schema = def.schemas?.view;
    if (!schema) throw new Error('This record has no view layout.');
    const data = (await api.get(`${String(def.route ?? `/${resource}`).replace(/\/+$/, '')}/${id}`)).data;
    JsonFormModalService.openViewModal({
      data, schema: schema.data, uiSchema: schema.ui, http: api,
      modalTitle: def.title ?? 'Related record', modalSize: 'xl',
    });
  } catch (e) {
    message.value = errMsg(e);
  }
};

const openRelated = async (o: { resource: string; idField: string }, r: Record<string, unknown>) => {
  const id = get(r, o.idField);
  if (id == null) return;
  if (props.readonly) { await view(o.resource, String(id)); return; }
  const saved = (await openEdit(o.resource, String(id))) as { error?: string } | null;
  if (saved?.error) message.value = saved.error;
  else if (saved) await reload();
};

const add = async () => {
  if (props.readonly) return;
  message.value = '';
  const pid = Number(parentId.value);
  const created = (await openCreate(props.child, { [props.foreignKey]: Number.isNaN(pid) ? parentId.value : pid })) as { error?: string } | null;
  if (created?.error) message.value = created.error;
  else if (created) await reload();
};

const remove = async (r: Record<string, unknown>) => {
  if (props.readonly) return;
  message.value = '';
  if (!window.confirm(`Delete this ${props.title.toLowerCase().replace(/s$/, '')} (#${rowId(r)})?`)) return;
  try {
    await api.delete(`/${props.parent}/${parentId.value}/${props.child}/${rowId(r)}`);
    await reload();
  } catch (e) {
    message.value = errMsg(e);
  }
};
</script>
