// Per-target label/search rules for the EVWRIT codemod. Keys are Prisma model names.
// labelKey: field the autocomplete shows (may be the computed "label");
// display: field shown for the relation in tables/views; 'label' = computed onto included rows by shared/included-labels.ts;
// search: real columns for ?q=; searchVia: relation path searched instead (hook turns ?q= into a filter);
// expr: SQL for the computed label (alias `main`).
export const LABELS = {
  Text: { labelKey: 'title', display: 'title', search: ['title'] },
  Url: { labelKey: 'title', display: 'title', search: ['title', 'url'] },
  Image: { labelKey: 'filename', display: 'filename', search: ['filename'] },
  TextSelection: { labelKey: 'text', display: 'text', search: ['text'] },
  Level: { labelKey: 'label', display: 'label', search: ['attestedInText'],
    expr: "SELECT t.title || ' · L' || main.number FROM text t WHERE t.text_id = main.text_id" },
  Occupation: { labelKey: 'label', display: 'label', search: ['nameGr', 'nameEn'],
    expr: "main.name_gr || coalesce(' (' || main.name_en || ')', '')" },
  GreekLatin: { labelKey: 'label_full', display: 'label', search: ['label', 'english'], field: 'label_full',
    expr: "main.label || coalesce(' – ' || main.sublabel, '') || coalesce(' (' || main.english || ')', '')" },
  AgentiveRole: { labelKey: 'label', display: 'label', search: ['name', 'genericName'],
    expr: "main.name || coalesce(' (' || main.generic_name || ')', '')" },
  CommunicativeGoal: { labelKey: 'label', display: 'label', search: ['type', 'subtype'],
    expr: "main.type || coalesce(' / ' || main.subtype, '')" },
  LevelCategory: { labelKey: 'label', display: 'label', search: ['category', 'subcategory', 'hypercategory'],
    expr: "concat_ws(' › ', main.hypercategory, main.category, main.subcategory)" },
  Location: { labelKey: 'label', display: 'label', search: ['name'],
    expr: "main.name || coalesce(' (TM ' || main.tm_id || ')', '')" },
  AncientPerson: { labelKey: 'label', display: 'label', search: ['name', 'alias'],
    expr: "coalesce(main.name, '?') || coalesce(' (TM ' || main.tm_id || ')', '')" },
  Attestation: { labelKey: 'label', display: 'label', search: ['comment'], searchVia: 'ancientPerson.name',
    expr: "coalesce((SELECT p.name FROM ancient_person p WHERE p.ancient_person_id = main.ancient_person_id), '?')"
      + " || coalesce(' · ' || (SELECT string_agg(r.name, ', ') FROM attestation__role ar JOIN role r ON r.role_id = ar.role_id WHERE ar.attestation_id = main.attestation_id), '')"
      + " || coalesce(' · ' || (SELECT t.title || ' L' || l.number FROM level l JOIN text t ON t.text_id = l.text_id WHERE l.level_id = main.level_id), '')" },
  GenericTextStructure: { labelKey: 'label', display: 'label', search: ['components'],
    expr: "coalesce((SELECT p.name FROM generic_text_structure_part p WHERE p.generic_text_structure_part_id = main.generic_text_structure_part_id), '?')"
      + " || coalesce(' ' || main.generic_text_structure_part_number, '')"
      + " || coalesce(' · ' || (SELECT t.title FROM text_selection s JOIN text t ON t.text_id = s.text_id WHERE s.text_selection_id = main.text_selection_id), '')" },
  LayoutTextStructure: { labelKey: 'label', display: 'label', search: ['comment'],
    expr: "coalesce((SELECT p.name FROM layout_text_structure_part p WHERE p.layout_text_structure_part_id = main.layout_text_structure_part_id), '?')"
      + " || coalesce(' ' || main.layout_text_structure_part_number, '')"
      + " || coalesce(' · ' || (SELECT t.title FROM text_selection s JOIN text t ON t.text_id = s.text_id WHERE s.text_selection_id = main.text_selection_id), '')" },
};
export const DEFAULT_LABEL = { labelKey: 'name', display: 'name', search: ['name'] };
// FK columns that stay hidden (anchors / set by the app, never picked by hand).
export const KEEP_HIDDEN_FK = new Set(['textSelectionId']);
// Back-relation columns shown as editable sub-tables (resource name -> column -> label).
// Everything else stays `embed:false` and hidden.
export const SUBTABLES = {
  text: {
    level: 'Levels', textLocation: 'Places (written / found)',
    textKeyword: 'Keywords', textProject: 'Projects', textLanguage: 'Languages', textScript: 'Scripts',
    textSocialDistance: 'Social distance', textCollaborator: 'Collaborators',
    textMaterial: 'Material', textForm: 'Form', textWritingDirection: 'Writing direction', textPreservationState: 'Preservation state',
    textImage: 'Images', textUrl: 'Links', textTranslation: 'Translation', textFlags: 'Flags',
  },
  level: {
    levelLevelCategory: 'Text type', levelCommunicativeGoal: 'Communicative goal', levelAgentiveRole: 'Agentive role',
    levelGreekLatin: 'Ancient label', levelProductionStage: 'Production stage', levelObject: 'Objects',
    attestation: 'People (attestations)', genericTextStructure: 'Generic structure',
  },
  genericTextStructure: { genericTextStructureAnnotation: 'Annotations' },
  layoutTextStructure: { layoutTextStructureAnnotation: 'Annotations' },
  location: { locationRegion: 'Regions', textLocation: 'Texts (written / found here)' },
  region: { locationRegion: 'Locations' },
  archive: { text: 'Texts' },
  project: { textProject: 'Texts' },
  collaborator: { textCollaborator: 'Texts' },
  url: { textUrl: 'Texts' },
  ancientPerson: { attestation: 'Attestations' },
  attestation: { attestationRole: 'Roles', attestationOccupation: 'Occupations', attestationSocialRank: 'Social rank', attestationHonorificEpithet: 'Honorific epithets' },
};
