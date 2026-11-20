import type { PropType } from 'vue';

export type ViewerAnnotation = {
  id: string;
  start: number;
  end: number;
  label: string;
  target: 'highlight' | 'underline' | 'gutter';
  selectedText: string;
};

export type AnnotatedTextValue = {
  text: string;
  annotations: ViewerAnnotation[];
};

export const AnnotatedTextViewerProperties = {
  modelValue: { type: Object as PropType<AnnotatedTextValue | null>, default: null },
  appliedOptions: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
};
