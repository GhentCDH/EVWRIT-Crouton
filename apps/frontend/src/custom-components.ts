import { customComponentIs, type CustomComponentEntry } from '@ghentcdh/crouton-vue';
import { defineComponent, h, markRaw, type Component } from 'vue';

import AnnotatedTextViewer from './components/AnnotatedTextViewer.vue';
import AnnotationContextList from './components/AnnotationContextList.vue';
import AnnotationContextHeader from './components/AnnotationContextHeader.vue';
import ChildList, { type ChildColumn } from './components/ChildList.vue';
import ExternalLinks from './components/ExternalLinks.vue';
import MaterialityLink from './components/MaterialityLink.vue';
import PapyrusImage from './components/PapyrusImage.vue';
import TextAnnotations from './components/TextAnnotations.vue';
import TextPapyrus from './components/TextPapyrus.vue';
import RelationLabels from './components/RelationLabels.vue';
import WorkspaceHeader from './components/WorkspaceHeader.vue';
import EditionHelp from './components/EditionHelp.vue';
import RecordSafety from './components/RecordSafety.vue';

type ChildListConfig = {
  title: string; parent: string; child: string; childId: string; foreignKey: string;
  columns: ChildColumn[]; sort?: string;
  listUrl?: string; enrichUrl?: string; canAdd?: boolean; canDelete?: boolean; hint?: string;
};

// Layout components get no props from crouton, so each ChildList usage is a named wrapper.
const childList = (name: string, cfg: ChildListConfig): Component =>
  defineComponent({ name, setup: () => () => h(ChildList, cfg) });

const links = (name: string, kind: 'text' | 'person' | 'place'): Component =>
  defineComponent({ name, setup: () => () => h(ExternalLinks, { kind }) });

const person = { resource: 'ancientPerson', idField: 'ancientPersonId' };

const CHILD_LISTS: Record<string, ChildListConfig> = {
  TextLevels: {
    title: 'Levels', parent: 'text', child: 'level', childId: 'levelId', foreignKey: 'textId', sort: 'number',
    enrichUrl: '/evwrit/text/{id}/level-summary',
    columns: [{ field: 'number', label: 'Level' }, { field: 'textTypes', label: 'Text type' }, { field: 'goals', label: 'Communicative goal' },
      { field: 'agentiveRoles', label: 'Agentive role' }, { field: 'productionStages', label: 'Production stage' },
      { field: 'attestedInText', label: 'Attested in text' }],
  },
  // everyone attested in the text, over all levels (FileMaker "Persons" box); added via the level
  TextPeople: {
    title: 'People', parent: 'text', child: 'attestation', childId: 'attestationId', foreignKey: 'levelId',
    listUrl: '/evwrit/text/{id}/people', canAdd: false, canDelete: false, hint: 'Add people on a level (Edit level → Attestations)',
    columns: [{ field: 'name', label: 'Person', open: person }, { field: 'tmId', label: 'TM ID' }, { field: 'roles', label: 'Role' },
      { field: 'levelNumber', label: 'Level' }],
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
  { tester: customComponentIs('RelationLabels', 10), renderer: markRaw(RelationLabels) },
  { tester: customComponentIs('RecordSafety', 10), renderer: markRaw(RecordSafety) },
  { tester: customComponentIs('TextPapyrusReadOnly', 10), renderer: markRaw(defineComponent({ setup: () => () => h(TextPapyrus, { readonly: true }) })) },
  { tester: customComponentIs('TextWorkspaceHeader', 10), renderer: markRaw(WorkspaceHeader) },
  { tester: customComponentIs('TextWorkspaceHeaderReadOnly', 10), renderer: markRaw(defineComponent({ setup: () => () => h(WorkspaceHeader, { readonly: true }) })) },
  // Materiality page (#17): header with "Return to text", and the link to it from the text's Materiality tab
  { tester: customComponentIs('MaterialityHeader', 10), renderer: markRaw(defineComponent({ setup: () => () => h(WorkspaceHeader, { materiality: true }) })) },
  { tester: customComponentIs('MaterialityHeaderReadOnly', 10), renderer: markRaw(defineComponent({ setup: () => () => h(WorkspaceHeader, { materiality: true, readonly: true }) })) },
  { tester: customComponentIs('MaterialityLink', 10), renderer: markRaw(MaterialityLink) },
  { tester: customComponentIs('MaterialityLinkReadOnly', 10), renderer: markRaw(defineComponent({ setup: () => () => h(MaterialityLink, { readonly: true }) })) },
  { tester: customComponentIs('WorkbenchHeader', 10), renderer: markRaw(defineComponent({ setup: () => () => h(WorkspaceHeader, { workbench: true }) })) },
  { tester: customComponentIs('EditionHelp', 10), renderer: markRaw(EditionHelp) },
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
  { tester: customComponentIs('AnnotationContextHeader', 10), renderer: markRaw(AnnotationContextHeader) },
  { tester: customComponentIs('TextLinks', 10), renderer: markRaw(links('TextLinks', 'text')) },
  { tester: customComponentIs('PersonLinks', 10), renderer: markRaw(links('PersonLinks', 'person')) },
  { tester: customComponentIs('PlaceLinks', 10), renderer: markRaw(links('PlaceLinks', 'place')) },
  { tester: customComponentIs('PapyrusImage', 10), renderer: markRaw(PapyrusImage) },
  { tester: customComponentIs('TextPapyrus', 10), renderer: markRaw(TextPapyrus) },
  ...Object.entries(CHILD_LISTS).map(([name, cfg]) => ({
    tester: customComponentIs(`${name}ReadOnly`, 10),
    renderer: markRaw(childList(`${name}ReadOnly`, { ...cfg, readonly: true, canAdd: false, canDelete: false })),
  })),
  ...Object.entries(CHILD_LISTS).map(([name, cfg]) => ({
    tester: customComponentIs(name, 10),
    renderer: markRaw(childList(name, cfg)),
  })),
];
