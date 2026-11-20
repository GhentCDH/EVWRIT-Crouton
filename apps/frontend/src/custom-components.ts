import { customComponentIs, type CustomComponentEntry } from '@ghentcdh/crouton-vue';
import { markRaw } from 'vue';

import AnnotatedTextViewer from './components/AnnotatedTextViewer.vue';

export const customComponents: CustomComponentEntry[] = [
  {
    tester: customComponentIs('AnnotatedTextViewer', 10),
    renderer: markRaw(AnnotatedTextViewer),
  },
];
