import { reactive } from 'vue';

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
