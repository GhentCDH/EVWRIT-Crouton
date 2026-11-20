import { customComponentIs, type CustomComponentEntry } from '@ghentcdh/crouton-vue';
import { markRaw } from 'vue';

import AnnotatedTextViewer from './components/AnnotatedTextViewer.vue';
import AnnotationContextList from './components/AnnotationContextList.vue';
import TextAnnotations from './components/TextAnnotations.vue';

export const customComponents: CustomComponentEntry[] = [
  {
    tester: customComponentIs('AnnotatedTextViewer', 10),
    renderer: markRaw(AnnotatedTextViewer),
  },
  {
    tester: customComponentIs('AnnotationContextList', 10),
    renderer: markRaw(AnnotationContextList),
  },
  {
    tester: customComponentIs('TextAnnotations', 10),
    renderer: markRaw(TextAnnotations),
  },
];
