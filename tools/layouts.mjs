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
const concept = ({ form, view, rel = [], tbl }) => ({
  form: { container: page, items: [grid(...form), ...(rel.length ? [related(...rel)] : [])] },
  view: { container: page, items: [grid(...(view ?? form.map((i) => (typeof i === 'object' && i.readonly ? { id: i.id, colspan: i.colspan } : i)))), ...(rel.length ? [related(...rel)] : [])] },
  ...(tbl ? { table: tbl } : {}),
});
const linkTable = (...ids) => ({ table: { density: 'compact', items: ids.map((id) => ({ id })) } });

export const COLUMN_LABELS = {
  text: { textId: 'EVWRIT ID', tmId: 'TM ID', title: 'Title', era: 'Era', eraId: 'Era', yearBegin: 'Year begin', yearEnd: 'Year end', archive: 'Archive', archiveId: 'Archive' },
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
    tbl: table([sort('name'), s('tmId', 'sm'), { id: 'locationType', width: 'md' }]),
  }),
  region: concept({ form: [ro('regionId'), c('name', 10)], rel: ['locationRegion'], tbl: table([sort('name')]) }),
  textLocation: linkTable('text', 'location', 'isWritten', 'isFound', 'isUncertain'),
  locationRegion: linkTable('location', 'region'),
  archive: concept({ form: [ro('archiveId'), c('name', 10)], rel: ['text'], tbl: table([sort('name')]) }),
  project: concept({ form: [ro('projectId'), c('name', 10)], rel: ['textProject'], tbl: table([sort('name')]) }),
  collaborator: concept({ form: [ro('collaboratorId'), c('name', 10)], rel: ['textCollaborator'], tbl: table([sort('name')]) }),
  url: concept({ form: [ro('urlId'), c('title', 4), c('url', 6)], rel: ['textUrl'], tbl: table([sort('title'), { id: 'url' }]) }),
  textProject: linkTable('text', 'project'),
  textCollaborator: linkTable('text', 'collaborator'),
  textUrl: linkTable('text', 'url'),
  textKeyword: linkTable('text', 'keyword'),
  // Text: table now (Phase 5 completes form/view)
  text: { table: table([s('textId', 'xs'), s('tmId', 'xs'), sort('title'), { id: 'era', width: 'md' }, s('yearBegin', 'xs'), s('yearEnd', 'xs')]) },
};
