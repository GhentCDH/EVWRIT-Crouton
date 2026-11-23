import { reactive } from 'vue';
import type { AnnotatedTextValue } from '../components/AnnotatedTextViewer.properties';

/** Layer colours: QAS palette (typography red, orthography orange, language blue, syntax green,
 *  lexis pink, morphology brown, hands purple) + structure layers. */
export const LAYER_COLORS: Record<string, string> = {
  typography: '#e61919',
  orthography: '#f58231',
  language: '#1e64c8',
  morpho_syntactical: '#18aa2a',
  lexis: '#f032e6',
  morphology: '#8b5a2b',
  handshift: '#7b2cbf',
  gts: '#6a4c93',
  gtsa: '#bb4430',
  lts: '#335c67',
  ltsa: '#0f8b8d',
};

export const LAYER_NAMES: Record<string, string> = {
  typography: 'Typography',
  orthography: 'Orthography',
  language: 'Language',
  morpho_syntactical: 'Syntax',
  lexis: 'Lexis',
  morphology: 'Morphology',
  handshift: 'Handwriting',
  gts: 'Generic structure',
  gtsa: 'Generic structure annotation',
  lts: 'Layout structure',
  ltsa: 'Layout structure annotation',
};

export const layerColor = (kind: string) => LAYER_COLORS[kind] ?? '#666666';
export const layerName = (kind: string) => LAYER_NAMES[kind] ?? kind;

/** State shared by AnnotatedTextViewer and AnnotationContextList on the workbench page. */
export const annotationLayers = reactive({
  /** kind -> visible (missing = visible) */
  visible: {} as Record<string, boolean>,
  /** key ("typography:123") of the annotation clicked in the viewer */
  selectedKey: null as string | null,
});

export const isLayerVisible = (kind: string) => annotationLayers.visible[kind] !== false;

/** A refresh replaces the complete read model, so cards and highlights cannot diverge. */
export const annotationRefresh = reactive({
  textId: '',
  version: 0,
  viewer: null as AnnotatedTextValue | null,
});

export const publishAnnotationRefresh = (textId: string, viewer: AnnotatedTextValue) => {
  annotationRefresh.textId = textId;
  annotationRefresh.viewer = viewer;
  annotationRefresh.version++;
};

/** Selection belongs to a text; layer preferences intentionally survive navigation. */
let selectedTextId: string | undefined;
export const scopeAnnotationSelection = (textId: string | undefined) => {
  if (selectedTextId === textId) return;
  selectedTextId = textId;
  annotationLayers.selectedKey = null;
  annotationRefresh.textId = '';
  annotationRefresh.viewer = null;
};

export type ContextLine = { index: number; label: string | null; content: string; highlight?: [number, number] | null; role: 'before' | 'span' | 'after' };
export type AnnotationItem = {
  key: string; kind: string; resource: string; recordId: number; status: string;
  storedText: string; found: string | null; lineStart: number | null; lineEnd: number | null;
  lines: ContextLine[]; chips: { attr: string; value: string }[]; revisionStatus: string | null;
};
