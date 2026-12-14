// Hand-designed layouts per resource, applied by `crouton-codemod.mjs --layouts`.
// Column labels live in COLUMN_LABELS (crouton ignores per-item labels in layout.table).
const page = { mode: 'page' };
const grid = (...items) => ({ type: 'grid', items });
const related = (...items) => ({ type: 'group', title: 'Related', items });
const ro = (id, colspan = 2) => ({ id, readonly: true, colspan });
const c = (id, colspan) => ({ id, colspan });
const table = (items, extra = {}) => ({ pageSize: 50, pageSizes: [20, 50, 100], density: 'compact', rowClick: 'edit', items, ...extra });
const sort = (id, dir = 'asc') => ({ id, sortable: true, defaultSort: dir });
const s = (id, width) => ({ id, sortable: true, ...(width ? { width } : {}) });
// form uses FK ids (autocomplete), view uses relation columns (label chips)
// `after`: extra items under the field grid (e.g. external links)
const concept = ({ form, view, rel = [], tbl, after = [] }) => ({
  form: { container: page, items: [grid(...form), ...after, ...(rel.length ? [related(...rel)] : [])] },
  view: { container: page, items: [grid(...(view ?? form.map((i) => (typeof i === 'object' && i.readonly ? { id: i.id, colspan: i.colspan } : i)))), ...after, ...(rel.length ? [related(...rel)] : [])] },
  ...(tbl ? { table: tbl } : {}),
});
const linkTable = (...ids) => ({ table: { density: 'compact', items: ids.map((id) => ({ id })) } });

const group = (title, ...items) => ({ type: 'group', title, items });
// crouton 0.2 tabs: one tab per child, labelled by the child's `title` (a vertical node loses it, so a group;
// style.css hides the group's repeated heading); one form, one Save. No props.syncQuery: tabbed forms nest
// (a level modal over the text page) and would share the one ?tab= key, and a record URL can't be reloaded
// anyway (CROUTON-ISSUES #15).
const tab = (title, ...items) => ({ type: 'group', title, items });
const tabs = (...items) => ({ type: 'tabs', items });
// Children that have sub-tables of their own (levels, attestations, texts, GTS) are shown with the
// ChildList components (apps/frontend/src/custom-components.ts), not crouton sub-tables: crouton's inline
// nested forms replay the shared relation_* URL params at every depth (CROUTON-ISSUES #31).

// Extra column properties merged by --layouts (data rules the layout can't express).
// annotation revision status is free text in the DB; the revision_status table holds unrelated junk ("| Levels"),
// so offer the values actually in use (tools/sql: select revision_status, count(*) … ) as a select
const REVISION_VALUES = ['in progress', 'done', '? (delete)'];
const REVISION = { label: 'Revision status', fieldInput: { type: 'select', options: { resource: undefined, options: REVISION_VALUES.map((v) => ({ label: v, value: v })), labelKey: 'label', valueKey: 'value', storeValue: true, clearable: true, values: REVISION_VALUES.map((v) => ({ label: v, value: v })) } } };
const ANN_KINDS = ['typographyAnnotation', 'orthographyAnnotation', 'lexisAnnotation', 'morphologyAnnotation', 'morphoSyntacticalAnnotation', 'languageAnnotation', 'handshiftAnnotation'];
// Lists whose "Selected text" table cell links to the annotation workbench (OpenInWorkbench, issue #6/#16);
// keep in step with ANNOTATION_KINDS in apps/frontend/src/lib/workbench-link.ts.
export const WORKBENCH_LINK = [...ANN_KINDS, 'genericTextStructure', 'layoutTextStructure', 'genericTextStructureAnnotation', 'layoutTextStructureAnnotation'];

// ---- annotation list filters (issue #16) ----
// Annotation lists get a Filters panel on their attributes: every vocabulary relation of the layer, the structure
// part for GTS/LTS, and the revision status. Crouton builds the panel from the columns in operations.findAll.filter
// (also the server allowlist; entries already there, e.g. lookup search, are kept). A manyToOne relation column
// filters on its displayKey (the vocabulary name: "contains" / "equals"); the FK id column would only take a raw id,
// crouton 0.2 has no vocabulary picker in the panel. Text-level filters (era, text type, project, title) are relation
// paths (textSelection.text.eraId): crouton 0.2 allows them on the API but gives them no panel control (see #4).
export const annotationFilterCols = (j) => {
  if (!WORKBENCH_LINK.includes(j.name)) return [];
  const cols = j.columns ?? {};
  const fks = Object.keys(cols).filter((k) => /^(annotation|textStructure)[A-Z].*Id$/.test(k) || /TextStructurePartId$/.test(k));
  const relOf = (fk) => Object.keys(cols).find((k) => cols[k].relation?.type === 'manyToOne' && cols[k].relation.foreignKey === fk);
  return [...fks.map((fk) => relOf(fk)).filter(Boolean), ...(cols.revisionStatus ? ['revisionStatus'] : [])];
};

export const COLUMN_PROPS = {
  ...Object.fromEntries(ANN_KINDS.map((k) => [k, { revisionStatus: REVISION }])),
  text: {
    // the edition text anchors all annotation offsets: editable when creating, locked afterwards
    text: { fieldInput: { type: 'textarea', options: { disabledWhen: { field: 'textId', exists: true } } } },
    // NOT NULL in the DB but produced by import/processing: start as ' ' (crouton adds minLength 1 to non-null strings); the text hook stores ''
    textLemmas: { required: false, fieldInput: { defaultValue: ' ' } }, textScrubbed: { required: false, fieldInput: { defaultValue: ' ' } },
    textEdited: { required: false, fieldInput: { defaultValue: ' ' } }, apparatus: { required: false, fieldInput: { defaultValue: ' ' } },
  },
};

// ---- annotation forms, generated from the resource's own columns ----
const fkCols = (j) => Object.keys(j.columns ?? {}).filter((k) => /^(annotation|textStructure)[A-Z].*Id$/.test(k));
const human = (k) => k.replace(/^annotation/, '').replace(/^textStructure/, '').replace(/Id$/, '');
const catOf = (k, cats) => cats.find((c) => human(k).startsWith(c));
const review = (j) => {
  const cols = ['revisionStatus', 'created', 'createdBy', 'modified', 'modifiedBy'].filter((col) => j.columns?.[col]);
  return cols.length ? [group('Review', grid(...cols.map((col) => (col === 'revisionStatus' ? c(col, 4) : ro(col, 2)))))] : [];
};
const selectionHeader = (j) => grid({ id: 'textSelection', colspan: 12, label: 'Selected text' });
/** categories → one group per category with its form/content/context (or other) fields in a row */
const annotationForm = (cats, extraTop = [], rel = []) => (j) => {
  const fks = fkCols(j);
  const groups = cats.map((cat) => ({ cat, items: fks.filter((k) => catOf(k, cats) === cat) })).filter((g) => g.items.length);
  const rest = fks.filter((k) => !catOf(k, cats));
  const span = (n) => (n >= 3 ? 4 : n === 2 ? 6 : 12);
  const body = [
    // read-only text context (title, era, archive, level types/goals) — task 11.6
    ...(j.columns?.textSelectionId ? [{ component: 'AnnotationContextHeader' }] : []),
    ...(extraTop.length ? [grid(...extraTop.filter((x) => j.columns?.[x.id ?? x]))] : []),
    ...groups.map((g) => group(g.cat.replace(/([A-Z])/g, ' $1').trim(), grid(...g.items.map((k) => c(k, span(g.items.length)))))),
    ...(rest.length ? [group('Attributes', grid(...rest.map((k) => c(k, 4))))] : []),
    ...(j.columns?.comment && !extraTop.some((x) => (x.id ?? x) === 'comment') ? [grid(c('comment', 12))] : []),
    ...(rel.length ? [related(...rel)] : []),
    ...review(j),
  ];
  // relation columns don't render in forms (crouton drops them from the form data schema), so the
  // "Selected text" header is view-only; the in-context list shows the text around it anyway
  return { form: { container: { mode: 'modal', size: 'xl' }, items: body }, view: { container: { mode: 'modal', size: 'xl' }, items: [selectionHeader(j), ...body] } };
};
const TYPO_CATS = ['Correction', 'Insertion', 'Deletion', 'Abbreviation', 'Accronym', 'Symbol', 'Vacat', 'Punctuation', 'Accentuation', 'WordSplitting', 'WordClass', 'PositionInText'];
const HAND_CATS = ['ScriptType', 'DegreeOfFormality', 'Expansion', 'Slope', 'Curvature', 'Connectivity', 'Orientation', 'Regularity', 'Lineation', 'Weight'];
const SYNTAX_CATS = ['Coherence', 'Complementation', 'Subordination', 'Relativisation', 'Modality', 'Aspect', 'Case', 'Clitic', 'Type'];
const LANG_CATS = ['Codeswitching', 'Bigraphism', 'Other'];

// Resource titles (shown as sub-table headings and dialog titles).
export const TITLES = {
  levelLevelCategory: 'Text type', levelGreekLatin: 'Ancient label', levelCommunicativeGoal: 'Communicative goal',
  levelAgentiveRole: 'Agentive role', levelProductionStage: 'Production stage', levelObject: 'Objects',
  textKeyword: 'Keywords', textProject: 'Projects', textLocation: 'Places', textLanguage: 'Languages', textScript: 'Scripts',
  textSocialDistance: 'Social distance', textCollaborator: 'Collaborators', textMaterial: 'Material', textForm: 'Form',
  textWritingDirection: 'Writing direction', textPreservationState: 'Preservation state', textImage: 'Images', textUrl: 'Links',
  textTranslation: 'Translation', textFlags: 'Flags', locationRegion: 'Regions',
  attestationRole: 'Roles', attestationOccupation: 'Occupations', attestationSocialRank: 'Social rank', attestationHonorificEpithet: 'Honorific epithets',
  attestation: 'Attestations', level: 'Levels', ancientPerson: 'Ancient persons', location: 'Locations', text: 'Texts',
};

export const COLUMN_LABELS = {
  ancientPerson: { ancientPersonId: 'ID', tmId: 'TM ID', gender: 'Gender', genderId: 'Gender' },
  attestation: { attestationId: 'ID', ancientPerson: 'Person', ancientPersonId: 'Person', level: 'Level', levelId: 'Level',
    attestationHypertype: 'Hypertype', attestationHypertypeId: 'Hypertype', graphType: 'Graph type', graphTypeId: 'Graph type',
    locationType: 'Domicile type', locationTypeId: 'Domicile type', remarkSocialBackground: 'Social background (remark)',
    occupationIsOvert: 'Occupation is overt', occupationIsFormer: 'Former occupation', occupationIsCollective: 'Collective occupation' },
  text: { textId: 'EVWRIT ID', tmId: 'TM ID', title: 'Title', era: 'Era', eraId: 'Era', yearBegin: 'Year begin', yearEnd: 'Year end', archive: 'Archive', archiveId: 'Archive',
    revisionStatusRef: 'Revision status', revisionStatusId: 'Revision status', revisionStatus: 'Revision status (legacy text)', textFormat: 'Format', textFormatId: 'Format',
    preservationStatusW: 'Preservation (width)', preservationStatusWId: 'Preservation (width)', preservationStatusH: 'Preservation (height)', preservationStatusHId: 'Preservation (height)',
    marginFiller: 'Margin filler', marginFillerId: 'Margin filler', marginWriting: 'Writing in margin', marginWritingId: 'Writing in margin', drawing: 'Drawing', drawingId: 'Drawing',
    text: 'Text (edition)', textLemmas: 'Lemmas', textScrubbed: 'Text (scrubbed)', textEdited: 'Text (edited)', isRecto: 'Recto', isVerso: 'Verso', isTransversaCharta: 'Transversa charta' },
  textTranslation: { text: 'Translation', isoLanguageId: 'Language (ISO)' },
  level: { levelId: 'ID', number: 'Level', attestedInText: 'Attested in text', text: 'Text', textId: 'Text' },
  levelProductionStage: { isUncertain: 'Uncertain' },
  location: { locationId: 'ID', tmId: 'TM ID', locationType: 'Default type', defaultLocationTypeId: 'Default type' },
  textLocation: { isWritten: 'Written', isFound: 'Found', isUncertain: 'Uncertain' },
  archive: { archiveId: 'ID' }, project: { projectId: 'ID' }, collaborator: { collaboratorId: 'ID' }, url: { urlId: 'ID', url: 'URL' },
  region: { regionId: 'ID' },
};

export const LAYOUTS = {
  location: concept({
    form: [ro('locationId'), c('name', 4), c('tmId', 2), c('defaultLocationTypeId', 4)],
    view: [c('locationId', 2), c('name', 4), c('tmId', 2), c('locationType', 4)],
    rel: ['locationRegion', 'textLocation'],
    after: [{ component: 'PlaceLinks' }],
    tbl: table([sort('name'), s('tmId', 'sm'), { id: 'locationType', width: 'md' }]),
  }),
  region: concept({ form: [ro('regionId'), c('name', 10)], rel: ['locationRegion'], tbl: table([sort('name')]) }),
  textLocation: linkTable('text', 'location', 'isWritten', 'isFound', 'isUncertain'),
  locationRegion: linkTable('location', 'region'),
  archive: concept({ form: [ro('archiveId'), c('name', 10)], rel: [{ component: 'ArchiveTexts' }], tbl: table([sort('name')]) }),
  project: concept({ form: [ro('projectId'), c('name', 10)], rel: ['textProject'], tbl: table([sort('name')]) }),
  collaborator: concept({ form: [ro('collaboratorId'), c('name', 10)], rel: ['textCollaborator'], tbl: table([sort('name')]) }),
  url: concept({ form: [ro('urlId'), c('title', 4), c('url', 6)], rel: ['textUrl'], tbl: table([sort('title'), { id: 'url' }]) }),
  textProject: linkTable('text', 'project'),
  textCollaborator: linkTable('text', 'collaborator'),
  textUrl: linkTable('text', 'url'),
  textKeyword: linkTable('text', 'keyword'),
  ancientPerson: {
    form: { container: page, items: [tabs(
      tab('Person', grid(ro('ancientPersonId'), c('name', 4), c('alias', 3), c('patronymic', 3), c('tmId', 2), c('genderId', 3)), { component: 'PersonLinks' }),
      tab('Attestations', { component: 'PersonAttestations' }),
    )] },
    view: { container: page, items: [tabs(
      tab('Person', grid(c('ancientPersonId', 2), c('name', 4), c('alias', 3), c('patronymic', 3), c('tmId', 2), c('gender', 3)), { component: 'PersonLinks' }),
      tab('Attestations', { component: 'PersonAttestations' }),
    )] },
    table: table([sort('name'), s('alias', 'md'), s('patronymic', 'md'), s('tmId', 'xs'), { id: 'gender', width: 'xs' }]),
  },
  attestation: {
    form: { container: page, items: [
      group('Who & where', grid(ro('attestationId'), c('ancientPersonId', 5), c('levelId', 3), c('attestationHypertypeId', 2))),
      tabs(tab('Social profile',
        group('Social profile', grid(c('educationId', 3), c('ageId', 3), c('graphTypeId', 3), c('domicileId', 3), c('locationTypeId', 3),
          c('occupationIsOvert', 3), c('occupationIsFormer', 3), c('occupationIsCollective', 3))),
        group('Remarks', grid(c('remarkSocialBackground', 6), c('comment', 6)))),
      tab('Roles & occupations', 'attestationRole', 'attestationOccupation', 'attestationSocialRank', 'attestationHonorificEpithet')),
    ] },
    view: { container: page, items: [
      group('Who & where', grid(c('attestationId', 2), c('ancientPerson', 5), c('level', 3), c('attestationHypertype', 2))),
      tabs(tab('Social profile',
        group('Social profile', grid(c('education', 3), c('age', 3), c('graphType', 3), c('domicile', 3), c('locationType', 3),
          c('occupationIsOvert', 3), c('occupationIsFormer', 3), c('occupationIsCollective', 3))),
        group('Remarks', grid(c('remarkSocialBackground', 6), c('comment', 6)))),
      tab('Roles & occupations', 'attestationRole', 'attestationOccupation', 'attestationSocialRank', 'attestationHonorificEpithet')),
    ] },
    table: table([{ id: 'ancientPerson' }, { id: 'level' }, { id: 'attestationHypertype', width: 'sm' }, { id: 'education', width: 'md' }, { id: 'graphType', width: 'sm' }]),
  },
  attestationRole: linkTable('role'),
  attestationOccupation: linkTable('occupation'),
  attestationSocialRank: linkTable('socialRank'),
  attestationHonorificEpithet: linkTable('honorificEpithet'),
  // Text: page with sections; FK ids in the form, relation chips in the view
  text: (() => {
    const col = (title, ...items) => ({ type: 'collapse', title, items });
    const sections = (fk) => [
      { component: 'TextWorkspaceHeader' },
      tabs(
        tab('Text and metadata',
          group('Identification', grid(fk ? ro('textId') : c('textId', 2), c('title', 4), c('tmId', 2), c(fk ? 'archiveId' : 'archive', 4),
            c(fk ? 'revisionStatusId' : 'revisionStatusRef', 3), c(fk ? 'textFormatId' : 'textFormat', 3), c('textFormatUncertain', 2), c('noKnownTranslation', 2)),
            { component: 'TextLinks' }),
          group('Date', grid(c('yearBegin', 3), c('yearEnd', 3), c(fk ? 'eraId' : 'era', 4), c('dateUncertain', 2))),
          group('Content', { component: 'EditionHelp' }, grid({ id: 'text', colspan: 12, type: 'textarea' }, { id: 'apparatus', colspan: 6, type: 'textarea' }, { id: 'summary', colspan: 6, type: 'textarea' },
            { id: 'content', colspan: 6, type: 'textarea' }, { id: 'remark', colspan: 6, type: 'textarea' }, c('comment', 4), c('note', 4), c('inventory', 4), c('archeologicalContext', 12))),
          col('Admin & derived data', grid(ro('created', 3), ro('createdBy', 3), ro('modified', 3), ro('modifiedBy', 3), ro('revisionStatus', 4),
            ro('greekRelative'), ro('latinRelative'), ro('copticRelative'), ro('arabicRelative'),
            ro('greekAbsolute'), ro('latinAbsolute'), ro('copticAbsolute'), ro('arabicAbsolute'),
            { id: 'textLemmas', readonly: true, colspan: 12, type: 'textarea' }, { id: 'textEdited', readonly: true, colspan: 12, type: 'textarea' }, { id: 'textScrubbed', readonly: true, colspan: 12, type: 'textarea' }))),
        tab('Materiality',
          group('Measurements & layout', { component: 'TextPapyrus' }, grid(
            c('isRecto', 2), c('isVerso', 2), c('isTransversaCharta', 2), c('rectoVersoUncertain', 3), c('writingDirectionUncertain', 3),
            c('width', 2), c(fk ? 'preservationStatusWId' : 'preservationStatusW', 4), c('height', 2), c(fk ? 'preservationStatusHId' : 'preservationStatusH', 4),
            c('isMeasurable', 2), c('dimension', 2), c('kollesis', 2), c('kollesisDir', 2), c('kollesisUncertain', 2), c('tomosSynkollesimos', 2),
            c('linesMin', 2), c('linesMax', 2), c('columnsMin', 2), c('columnsMax', 2), c('lettersPerLineMin', 2), c('lettersPerLineMax', 2),
            c('interlinearSpace', 2), c('marginTop', 2), c('marginBottom', 2), c('marginLeft', 2), c('marginRight', 2), c('tomosSynkollesimosUncertain', 2),
            c(fk ? 'marginFillerId' : 'marginFiller', 4), c(fk ? 'marginWritingId' : 'marginWriting', 4), c(fk ? 'drawingId' : 'drawing', 4),
            c('imageStatus', 3), c('materialityStatus', 3),
            ro('countLinesAuto'), ro('countWords'), ro('lettersPerLineAuto'))),
          group('Materiality (lists)', 'textMaterial', 'textForm', 'textWritingDirection', 'textPreservationState')),
        tab('Levels and people', { component: 'TextLevels' }, { component: 'TextPeople' }),
        tab('Places and classification',
          group('Places', 'textLocation'),
          group('Classification', 'textKeyword', 'textProject', 'textLanguage', 'textScript', 'textSocialDistance', 'textCollaborator')),
        tab('Translations and references',
          group('Translation & flags', 'textTranslation', 'textFlags'),
          group('Images & links', 'textImage', 'textUrl')),
      ),
    ];
    return {
      form: { container: page, items: sections(true) },
      view: { container: page, items: sections(false) },
      table: table([s('textId', 'xs'), s('tmId', 'xs'), sort('title'), { id: 'era', width: 'md' }, s('yearBegin', 'xs'), s('yearEnd', 'xs')]),
    };
  })(),
  typographyAnnotation: annotationForm([]),
  orthographyAnnotation: annotationForm([]),
  lexisAnnotation: annotationForm([]),
  morphologyAnnotation: annotationForm([]),
  morphoSyntacticalAnnotation: annotationForm(SYNTAX_CATS),
  languageAnnotation: annotationForm(LANG_CATS),
  handshiftAnnotation: annotationForm(HAND_CATS, [c('internalHandNum', 2), c('attestationId', 10)]),
  genericTextStructure: annotationForm([], [c('genericTextStructurePartId', 4), c('genericTextStructurePartNumber', 2), c('levelId', 6),
    c('components', 12), c('preservationStatus', 6), c('comment', 6)], ['genericTextStructureAnnotation']),
  genericTextStructureAnnotation: annotationForm([], [c('genericTextStructureId', 12)]),
  layoutTextStructure: annotationForm([], [c('layoutTextStructurePartId', 4), c('layoutTextStructurePartNumber', 2), c('preservationStatus', 6), c('comment', 12)], ['layoutTextStructureAnnotation']),
  layoutTextStructureAnnotation: annotationForm([], [c('layoutTextStructureId', 12)]),
  annotatedText: {
    form: { container: page, items: [{ component: 'WorkbenchHeader' }, grid(ro('title', 8), ro('tmId', 2), ro('annotationCount', 2), { id: 'annotatedText', colspan: 7, hideLabel: true }, { id: 'papyrus', colspan: 5, hideLabel: true }, { id: 'annotationList', colspan: 12, hideLabel: true })] },
  },
  level: {
    form: { container: page, items: [
      grid(ro('levelId'), c('textId', 5), c('number', 2), c('attestedInText', 3)),
      tabs(
        tab('Text type & ancient label', 'levelLevelCategory', 'levelGreekLatin'),
        tab('Communication', 'levelCommunicativeGoal', 'levelAgentiveRole', 'levelProductionStage', 'levelObject'),
        tab('People', { component: 'LevelAttestations' }),
        tab('Generic structure', { component: 'LevelStructures' }),
      ),
    ] },
    view: { container: page, items: [
      grid(c('levelId', 2), c('text', 5), c('number', 2), c('attestedInText', 3)),
      tabs(
        tab('Text type & ancient label', 'levelLevelCategory', 'levelGreekLatin'),
        tab('Communication', 'levelCommunicativeGoal', 'levelAgentiveRole', 'levelProductionStage', 'levelObject'),
        tab('People', { component: 'LevelAttestations' }),
        tab('Generic structure', { component: 'LevelStructures' }),
      ),
    ] },
    table: table([{ id: 'text' }, s('number', 'xs'), s('attestedInText', 'md')]),
  },
  levelLevelCategory: linkTable('levelCategory'), levelCommunicativeGoal: linkTable('communicativeGoal'),
  levelAgentiveRole: linkTable('agentiveRole'), levelGreekLatin: linkTable('greekLatin'),
  levelProductionStage: linkTable('productionStage', 'isUncertain'), levelObject: linkTable('object', 'amount', 'action'),
  textLanguage: linkTable('language'), textScript: linkTable('script'), textSocialDistance: linkTable('socialDistance'),
  textMaterial: linkTable('material'), textForm: linkTable('form'), textWritingDirection: linkTable('writingDirection'),
  textPreservationState: linkTable('preservationState'), textImage: linkTable('image'),
  textTranslation: { table: { density: 'compact', items: [{ id: 'isoLanguageId', width: 'xs' }, { id: 'text' }] } },
  textFlags: { table: { density: 'compact', items: [{ id: 'needsAttention' }, { id: 'reviewDone' }] } },
};

// Keep Crouton's native view modal: page-mode View incorrectly mounts an edit form in 0.1.0.
// These wrappers use the same components with mutations disabled for the read-only context.
const readOnlyComponents = new Set(['TextLevels', 'TextPeople', 'LevelAttestations', 'LevelStructures', 'PersonAttestations', 'ArchiveTexts', 'TextPapyrus', 'TextWorkspaceHeader']);
const readOnlyItems = (items) => items?.map((item) => {
  if (!item || typeof item !== 'object') return item;
  return { ...item,
    ...(item.component && readOnlyComponents.has(item.component) ? { component: `${item.component}ReadOnly` } : {}),
    ...(item.items ? { items: readOnlyItems(item.items) } : {}),
  };
});
const enhanceLayout = (layout, name) => ({
  ...layout,
  ...(layout.form ? { form: { ...layout.form, items: [...(name === 'annotatedText' ? [] : [{ component: 'RecordSafety' }]), ...(layout.form.items ?? [])] } } : {}),
  ...(layout.view ? { view: { ...layout.view,
    container: { ...layout.view.container, mode: 'modal', size: 'xl' },
    items: readOnlyItems(layout.view.items),
  } } : {}),
});
for (const [name, layout] of Object.entries(LAYOUTS)) {
  LAYOUTS[name] = typeof layout === 'function' ? (resource) => enhanceLayout(layout(resource), name) : enhanceLayout(layout, name);
}
