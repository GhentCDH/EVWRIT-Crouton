import { ModalService, resourceApi, useCrouton } from '@ghentcdh/crouton-vue';
import { markRaw } from 'vue';
import ReliableFormModal from '../components/ReliableFormModal.vue';
import { canOpenRelatedEditor } from './workflow-safety';

export type EditModalOptions = {
  context?: string; initialData?: Record<string, unknown>; fields?: string[]; title?: string;
};
type UiNode = Record<string, unknown> & { scope?: string; elements?: UiNode[] };
const onlyFields = (node: UiNode, fields: Set<string>): UiNode | null => {
  if ((node.options as { component?: string } | undefined)?.component === 'RecordSafety') return node;
  if (node.scope) return fields.has(node.scope.split('/').at(-1)!) ? node : null;
  if (!node.elements) return null;
  const elements = node.elements.map((child) => onlyFields(child, fields)).filter((child): child is UiNode => child !== null);
  return elements.length ? { ...node, elements } : null;
};

/** Native Crouton forms, lookups, uniqueness checks and resource transport.
 * The wrapper only waits for Save before dismissing; JsonFormModalService dismisses immediately.
 */
export const useEditModal = () => {
  const crouton = useCrouton();
  return async (name: string, id: string | number, options: EditModalOptions = {}): Promise<unknown | null> => {
    if (!canOpenRelatedEditor()) return null;
    const definition = await crouton.getFormDefById(name);
    if (!definition?.schemas?.form) throw new Error(`No form for resource "${name}"`);
    const record = await resourceApi(definition).getOneById(String(id)) as Record<string, unknown> | null;
    if (!record) return null;
    const original = definition.schemas.form;
    let schema = original.data as Record<string, unknown>;
    let uiSchema = original.ui as UiNode;
    if (options.fields) {
      const fields = new Set(options.fields);
      schema = { ...schema, properties: Object.fromEntries(Object.entries((schema.properties ?? {}) as object).filter(([key]) => fields.has(key))),
        required: ((schema.required ?? []) as string[]).filter((key) => fields.has(key)) };
      uiSchema = onlyFields(uiSchema, fields) ?? { type: 'VerticalLayout', elements: [] };
    }
    return new Promise((resolve) => ModalService.openModal({
      component: markRaw(ReliableFormModal),
      props: { definition, record, recordId: String(id), initialData: { ...record, ...options.initialData },
        schema, uiSchema, fields: options.fields, context: options.context,
        title: options.title ?? `Edit ${definition.title ?? name}`, onClose: resolve },
    }));
  };
};

export const useCreateModal = () => {
  const crouton = useCrouton();
  return async (name: string, initialData: Record<string, unknown>): Promise<unknown | null> => {
    if (!canOpenRelatedEditor()) return null;
    const definition = await crouton.getFormDefById(name);
    if (!definition?.schemas?.form) throw new Error(`No form for resource "${name}"`);
    const schema = definition.schemas.form;
    const defaults = schema.parseValue({}) as Record<string, unknown>;
    return new Promise((resolve) => ModalService.openModal({
      component: markRaw(ReliableFormModal),
      props: { definition, record: {}, initialData: { ...defaults, ...initialData }, creating: true,
        schema: schema.data, uiSchema: schema.ui, title: `Create ${definition.title ?? name}`, onClose: resolve },
    }));
  };
};
