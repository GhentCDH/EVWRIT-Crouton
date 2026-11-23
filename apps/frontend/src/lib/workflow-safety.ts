import { reactive } from 'vue';
import type { AxiosInstance } from 'axios';

export type EditScope = {
  element: HTMLElement; dirty: () => boolean; saved: boolean; saving: boolean; error: string;
};
export const editScopes = reactive(new Map<string, EditScope>());
export const saveError = (error: unknown): string => {
  const value = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return Array.isArray(value) ? value.map((v) => typeof v === 'object' && v && 'message' in v ? String(v.message) : String(v)).join('; ')
    : typeof value === 'string' ? value : 'Could not save. Your changes are still here. Please try again.';
};
export const hasUnsavedChanges = () => [...editScopes.values()].some((s) => !s.saved && s.dirty());
export const confirmDiscard = () => !hasUnsavedChanges() || window.confirm('Discard unsaved changes? Related records already saved will be kept.');

// A separate editor for the same record must not compete with the parent draft.
export const canOpenRelatedEditor = () => {
  const scope = [...editScopes.values()].find((s) => !s.element.closest('dialog') && !s.saved && s.dirty());
  if (!scope) return true;
  scope.error = 'Save or cancel your current changes before opening another editor.';
  scope.element.querySelector<HTMLElement>('[data-workflow-message]')?.focus();
  return false;
};

// Observe native submissions; Crouton continues to own transport, validation, and buttons.
export const installSaveTracking = (api: AxiosInstance) => {
  const requests = new WeakMap<object, EditScope>();
  api.interceptors.request.use((config) => {
    if (!['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase() || '')) return config;
    const scopes = [...editScopes.values()].filter((s) => s.element.isConnected);
    const focus = document.activeElement;
    const scope = scopes.reverse().find((s) => s.element.contains(focus));
    if (scope) {
      scope.saving = true; scope.error = ''; scope.saved = false;
      requests.set(config, scope);
    }
    return config;
  });
  api.interceptors.response.use((response) => {
    const scope = requests.get(response.config);
    if (scope) { scope.saving = false; scope.saved = true; }
    return response;
  }, (error) => {
    const scope = error.config && requests.get(error.config);
    if (scope) { scope.saving = false; scope.error = saveError(error); }
    return Promise.reject(error);
  });
};
