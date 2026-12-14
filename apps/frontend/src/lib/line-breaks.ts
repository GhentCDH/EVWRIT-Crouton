import { ref, watch } from 'vue';

/**
 * Line breaks in texts imported from FileMaker (edition, apparatus, lemmas, selections...) are stored as a
 * vertical tab (U+000B), which browsers do not show as a line break (issue #15). This only changes how they
 * are shown: stored values, form values and annotation offsets keep the original character.
 */
export type LineMode = 'compact' | 'expanded';

export const LINE_BREAK = '\u000b';
const STORAGE_KEY = 'evwrit.lineMode';

/** `compact`: each line break becomes ` | `. `expanded`: each line break becomes a real newline. */
export const formatLines = (value: string, mode: LineMode): string =>
  value.includes(LINE_BREAK) ? value.replaceAll(LINE_BREAK, mode === 'compact' ? ' | ' : '\n') : value;

const readMode = (): LineMode => {
  try { return localStorage.getItem(STORAGE_KEY) === 'expanded' ? 'expanded' : 'compact'; } catch { return 'compact'; }
};

/** One global display mode for read-only text fields, remembered in this browser. Tables are always compact. */
export const lineMode = ref<LineMode>(readMode());

watch(lineMode, (mode) => {
  try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* Private storage may be unavailable. */ }
});
