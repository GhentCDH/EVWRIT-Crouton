import { customComponentIs, type CustomComponentEntry } from '@ghentcdh/crouton-vue';
import { defineComponent, h, markRaw, type Component } from 'vue';

import AnnotatedTextViewer from './components/AnnotatedTextViewer.vue';
import AnnotationContextList from './components/AnnotationContextList.vue';
import ChildList, { type ChildColumn } from './components/ChildList.vue';
import PapyrusImage from './components/PapyrusImage.vue';
import TextAnnotations from './components/TextAnnotations.vue';
import TextPapyrus from './components/TextPapyrus.vue';

type ChildListConfig = {
  title: string; parent: string; child: string; childId: string; foreignKey: string;
  columns: ChildColumn[]; sort?: string;
};

// Layout components get no props from crouton, so each ChildList usage is a named wrapper.
const childList = (name: string, cfg: ChildListConfig): Component =>
  defineComponent({ name, setup: () => () => h(ChildList, cfg) });

const person = { resource: 'ancientPerson', idField: 'ancientPersonId' };

const CHILD_LISTS: Record<string, ChildListConfig> = {
  TextLevels: {
    title: 'Levels', parent: 'text', child: 'level', childId: 'levelId', foreignKey: 'textId', sort: 'number',
    columns: [{ field: 'number', label: 'Level' }, { field: 'attestedInText', label: 'Attested in text' }],
  },
  LevelAttestations: {
    title: 'Attestations', parent: 'level', child: 'attestation', childId: 'attestationId', foreignKey: 'levelId', sort: 'ancientPerson.label',
    columns: [{ field: 'ancientPerson.label', label: 'Person', open: person }],
  },
  LevelStructures: {
    title: 'Generic text structure', parent: 'level', child: 'genericTextStructure', childId: 'genericTextStructureId', foreignKey: 'levelId',
    sort: 'genericTextStructureId',
    columns: [{ field: 'genericTextStructurePart.name', label: 'Part' }, { field: 'genericTextStructurePartNumber', label: 'No.' },
      { field: 'components', label: 'Components' }],
  },
  PersonAttestations: {
    title: 'Attestations', parent: 'ancientPerson', child: 'attestation', childId: 'attestationId', foreignKey: 'ancientPersonId', sort: 'level.label',
    columns: [{ field: 'level.label', label: 'Level' }],
  },
  ArchiveTexts: {
    title: 'Texts', parent: 'archive', child: 'text', childId: 'textId', foreignKey: 'archiveId', sort: 'title',
    columns: [{ field: 'textId', label: 'EVWRIT ID' }, { field: 'tmId', label: 'TM ID' }, { field: 'title', label: 'Title' },
      { field: 'yearBegin', label: 'Year begin' }, { field: 'yearEnd', label: 'Year end' }],
  },
};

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
  { tester: customComponentIs('PapyrusImage', 10), renderer: markRaw(PapyrusImage) },
  { tester: customComponentIs('TextPapyrus', 10), renderer: markRaw(TextPapyrus) },
  ...Object.entries(CHILD_LISTS).map(([name, cfg]) => ({
    tester: customComponentIs(name, 10),
    renderer: markRaw(childList(name, cfg)),
  })),
];
