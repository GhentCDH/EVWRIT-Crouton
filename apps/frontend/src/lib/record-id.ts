import { useFormContext } from 'vee-validate';
import { computed, type ComputedRef } from 'vue';
import { useRoute } from 'vue-router';

/**
 * Id of the record whose form a custom component is rendered in.
 *
 * Layout `{ component }` items get no props from crouton (CROUTON-ISSUES #14), but they are rendered
 * inside crouton's vee-validate form, so the form values are available through `useFormContext()`.
 * `values.id` is the record id (every resource has the `withIdAlias` hook). Verified 2026-11-20 on a
 * page-mode form (text 4769), an inline child form (text 4769 under archive 256, where the route id is
 * the archive's) and a `useEditModal` modal (annotation 83206 on the workbench of text 4769).
 * The route `?id=` is only a fallback for components rendered outside a form.
 */
export const useRecordId = (field = 'id'): ComputedRef<string | undefined> => {
  const form = useFormContext();
  const route = useRoute();
  return computed(() => {
    const v = (form?.values as Record<string, unknown> | undefined)?.[field];
    if (v != null && v !== '') return String(v);
    if (form) return undefined; // inside a form without that field (e.g. a new record): never guess from the route
    const q = route.query.id;
    return typeof q === 'string' && q ? q : undefined;
  });
};
