import { JsonFormModalService, useCrouton, useApi } from '@ghentcdh/crouton-vue';

const errorMessage = (e: unknown): string => {
  const msg = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return Array.isArray(msg) ? msg.map((m) => (m as { message?: string })?.message ?? String(m)).join('; ') : (msg as string | undefined) ?? String(e);
};

/**
 * Open crouton's form modal to CREATE a record with prefilled values (e.g. the parent FK).
 * crouton-vue's exported `openFormModal` resolves the crouton instance outside component setup, so it
 * silently does nothing when called from a click handler; this variant captures it in setup.
 * Resolves with the created record, `{ error }` when the POST failed, or null when cancelled.
 */
export const useCreateModal = () => {
  const crouton = useCrouton();
  const api = useApi();
  return async (resource: string, initialData: Record<string, unknown>): Promise<unknown | null> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const def: any = await crouton.getFormDefById(resource);
    if (!def?.schemas?.form) throw new Error(`No form for resource "${resource}"`);
    const route = String(def.route ?? `/${resource}`).replace(/\/+$/, '');
    return new Promise((resolve) => {
      JsonFormModalService.openModal({
        initialData,
        schema: def.schemas.form.data,
        uiSchema: def.schemas.form.ui,
        modalSize: 'lg',
        modalTitle: `Create ${def.title ?? resource}`,
        saveLabel: 'Create',
        http: api,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onClose: async (res: any) => {
          if (!res?.valid) { resolve(null); return; }
          try {
            resolve((await api.post(route, { ...initialData, ...(res.data ?? {}) })).data);
          } catch (e) {
            resolve({ error: errorMessage(e) });
          }
        },
      });
    });
  };
};

/**
 * Open crouton's form modal to EDIT an existing record of another resource.
 * crouton-vue 0.1.0 only exports a create-only `openFormModal` (title "Create …", always POSTs),
 * so this builds the edit variant from the public JsonFormModalService + the resource's form schema.
 * Resolves with the saved record, or null when the dialog was cancelled.
 */
export const useEditModal = () => {
  // must run in component setup (inject)
  const crouton = useCrouton();
  const api = useApi();
  return async (resource: string, id: string | number): Promise<unknown | null> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const def: any = await crouton.getFormDefById(resource);
  if (!def?.schemas?.form) throw new Error(`No form for resource "${resource}"`);
  const route = String(def.route ?? `/${resource}`).replace(/\/+$/, '');
  const record = (await api.get(`${route}/${id}`)).data;
  return new Promise((resolve) => {
    JsonFormModalService.openModal({
      initialData: record,
      schema: def.schemas.form.data,
      uiSchema: def.schemas.form.ui,
      modalSize: 'lg',
      modalTitle: `Edit ${def.title ?? resource}`,
      saveLabel: 'Save',
      http: api,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      onClose: async (res: any) => {
        if (res && res.valid) {
          // send only the fields the form owns (the loaded record also carries relations/aliases)
          const allowed = Object.keys(def.schemas.form.data?.properties ?? {});
          const data = res.data ?? {};
          // a cleared field comes back undefined (dropped by JSON); send null so the DB value is cleared too
          const body = Object.fromEntries(allowed
            .filter((k) => k in data || (record?.[k] != null))
            .map((k) => [k, data[k] === undefined ? null : data[k]]));
          try {
            resolve((await api.patch(`${route}/${id}`, body)).data);
          } catch (e) {
            console.error('[openEditModal] save failed', e);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const msg = (e as any)?.response?.data?.message;
            resolve({ error: Array.isArray(msg) ? msg.map((m) => m.message ?? m).join('; ') : msg ?? String(e) });
          }
        } else resolve(null);
      },
    });
  });
  };
};
