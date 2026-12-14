# EVWRIT crouton — project conventions

Read this before changing any resource. Evidence for every rule is in `TASKS.md` → `## Log` (spike numbers in brackets). Crouton bugs we work around are listed in `CROUTON-ISSUES.md`.

## Regeneration
- Only run `pnpm exec crouton update resources --skip-pull --yes` (in the node container). It keeps existing columns and hand edits and adds new relation columns. Review `git diff` afterwards. [0.3, 0.7]
- To (re)generate only the Prisma client and zod types (CI, Dockerfile, after a fresh clone): `pnpm crouton generate --yes`. The generated client is not a pnpm workspace package (crouton 0.2); it resolves through the `tsconfig.base.json` path alias, and only `generated/default/types/package.json` is committed.
- Never `db pull` without re-applying the hand-added Prisma relations marked `// EVWRIT: relation added by hand` in `prisma/default/schema.prisma` (text.archive, text.textProject, text.textTranslation, archive.text, textProject.text, textTranslation.textRef). [0.7]
- After regeneration run `node tools/crouton-codemod.mjs --all`, then `pnpm exec crouton validate`. The codemod is idempotent. [0.11]
- After loading a new DB dump run `db/sql/sync-sequences.sql`, because the dumps leave id sequences behind. [0.6]

## Lookup (many-to-one) fields = searchable dropdown [0.4]
- **FK column** (e.g. `eraId`): no `relation` key. Use `fieldInput: {type:"autocomplete", options:{resource:"/<target>/resource.json", labelKey:"name", valueKey:"<targetPk>", storeValue:true, clearable:true}}` with `hiddenInTable/hiddenInView`.
- **Relation column** (e.g. `era`): `relation{manyToOne, resource:"../<target>/resource.json", foreignKey, displayKey}`, `displayKey`, `hiddenInForm`. Add it to `findAll/findOne.include`. It shows the label in tables and views.
- **Target lookup**: give it `operations.findAll.search:["name"]`, because the autocomplete sends `?q=` and crouton 0.2's default search may not cover the label column. No eq-filter hook is needed any more (crouton 0.2 sends `:equals`).
- Don't use `relation` on the FK column (the control silently doesn't render). `select` renders correctly since crouton 0.2, but the lookups are wired as autocompletes and should stay that way.
- Labels made of several fields: use `shared/computed-label.ts` (`withComputedLabel`) and set `labelKey:"label"`. Crouton `computed` columns are broken on this schema. [0.10]

## One-to-many / link tables = sub-table [0.6]
- **Parent column**: `relation{oneToMany, resource, foreignKey:"<parentPk>"}` + `fieldInput:{type:"relation", options:{display:"table"}}`. Add it to `findOne.include`. Chips mode shows no labels.
- **Parent `hooks.ts`**: `withIdAlias('<parentPk>')` (or with `withNextId`). Crouton's relation control needs `formValues.id`.
- **Parent `layout.form`**: must contain the PK item (read-only).
- **Child (link table)**:
  - its FK to the concept uses the lookup pattern above;
  - the parent FK is hidden but creatable;
  - its own `hooks.ts` (not `<parent>/hooks/<child>.ts`) is `childOf('<childPk>','<parentFk>',{model, uniqueWith:[otherFk], label})`. This gives a duplicate check that returns 409.
- Relations without a DB FK: add a Prisma-only relation field (no migration). [0.7]
- **Children that have sub-tables of their own** (text → levels, level → attestations / generic structure, person → attestations, archive → texts) are NOT crouton sub-tables: crouton's inline nested forms replay the shared `relation_*` URL params at every depth (CROUTON-ISSUES #31). Use a `ChildList` entry in `apps/frontend/src/custom-components.ts` (`{ component: 'TextLevels' }` in layouts.mjs); it edits/creates in modals (`useEditModal` / `useCreateModal`) and deletes through the parent sub-route. Options: `listUrl`, `enrichUrl` (extra fields by child id), `canAdd`, `canDelete`, `hint`. [11.7]
- `shared/scope-subresource-schemas.interceptor.ts` scopes the grandchild sub-tables in `GET /<parent>/<child>/schemas` (CROUTON-ISSUES #29) — keep it, it protects any remaining inline nesting.

## Ids [0.8]
- These tables have no id default: text, level, attestation, ancient_person, location, archive, agentive_role, communicative_goal, greek_latin, level_category, object, production_stage, generic/layout_text_structure(+_annotation). For them, compose `withIdAlias(pk, withNextId(model, pk))`, which gives max+1 per process.

## Layout and screen use [0.13, 0.14]
- **Core concepts** use `layout.view/form.container.mode:"page"` (full width), with explicit `layout.form`/`layout.view` sections and a short `layout.table`.
- **Tabs** (crouton 0.2 `"type":"tabs"`) on the long concept forms and views: Text (Text and metadata · Materiality · Levels and people · Places and classification · Translations and references), Level, Attestation, Ancient person. Build them in `tools/layouts.mjs` with `tabs(tab(title, …))`: a tab is a `group` (a `vertical` node loses its title, so the tab would be "Tab 1"); `style.css` visually hides the group's repeated heading in the panel. Identity rows (level ID/text/number, attestation "Who & where", the text workspace header) stay above the tabs. No `props.syncQuery`: tabbed forms nest (a level modal over the text page would read and move the page's `?tab=`) and record URLs can't be reloaded anyway (#15). One form, one Save; a tab with an invalid field shows a `!` badge, and RecordSafety's "Review errors" opens that tab and focuses the field (`data-control-id`).
- **View relation chips** (CROUTON-ISSUES #37): crouton's read-only chips are empty. `tools/crouton-codemod.mjs --layouts` (`viewRelations`) puts `options: {customComponent:"RelationLabels", labelPath}` on every visible relation item of every `layout.view` (generating a flat view for resources without one). `components/RelationLabels.vue` shows the name (chip still opens the related view), `— · Not set` when empty, and a count (`summary`) on the back side of link tables (a location's texts). Owning-side link columns get a nested findOne include (`textLocation.location`); never add one on the back side (GET /location/2058 became 87 MB). Composite `label` targets: the label only where `withIncludedLabels` adds it, otherwise the target's first plain column.
- **Second view on a model**: `textMateriality` is a second prisma resource on model `text` (#17) with only the materiality columns, so its PUT writes only those (crouton picks the update schema by column). Its `resource.json` columns/operations and `hooks.ts` are hand-made; the codemod generates only the model's own resource (`name === model`) and applies layouts/labels/sidebar to both. `crouton update resources` leaves it alone.
- **Modals** are 85vw via `apps/frontend/src/style.css`.
- **Related concepts** go at the bottom of both view and edit layouts as sub-tables (in their own tab on tabbed concepts). A related chip opens that concept's view modal; there are no page links, because crouton can't route to a record.
- **Custom layout components** get no props, but they render inside crouton's vee-validate form: read the record with `useRecordId(field = 'id')` (`apps/frontend/src/lib/record-id.ts`, `useFormContext().values`). It works in page mode, inline child forms and modals — never use `useRoute().query.id` (inside an inline child or a modal it is the outer page's id). To edit/create another resource from custom code use `useEditModal()` / `useCreateModal()` in `lib/edit-modal.ts` (crouton's `openFormModal` does nothing from a click handler, #32). [0.9, step 1 spike]
- **Modal saves**: crouton's `JsonFormModalService` closes the modal without awaiting an async save (CROUTON-ISSUES #34). `useEditModal` / `useCreateModal` therefore render `components/ReliableFormModal.vue`: it keeps crouton's `FormModal` + `resourceApi`, closes only after a successful save, keeps values and focuses an alert on failure, makes the dialog inert while saving (double submit = 1 request), and guards Escape both as keydown and as the native `<dialog>` `cancel` event (confirm when dirty, blocked while pending). Dirty tracking/unload guards: `lib/workflow-safety.ts` + `RecordSafety.vue`. `crouton.json` `autoSave:false` (explicit saves). [UX handoff 2026-11-23]
- **Cold deep links** (`?id=…&event=update` on a fresh load) still show the table (#15); the keyed `<router-view>` in App.vue only fixes component reuse between resources.
- Pages use the full content width: `style.css` lifts crouton's `max-w-screen-xl` page wrapper. [10.3]

## EVWRIT backend endpoints (`apps/backend/src/app/evwrit/evwrit.controller.ts`, prefix `evwrit/`)
- `media/image/:imageId` image proxy (secret `EVWRIT_MEDIA_SECRET` in `.env`, server-side only), `papyrus/:textId`, `config` (public text URL, `EVWRIT_PUBLIC_URL`, default QAS), `text/:id/level-summary`, `text/:id/people`, `selection/:id/context`. Plain SQL in `shared/papyrus.ts` / `shared/text-context.ts`.
- Nest DI under tsx (esbuild, no decorator metadata): inject with `@Inject(Token)`.
- Interceptors in `app.module.ts`: schema scoping (#29) and the delete guard: `DELETE` is refused with 409 while rows still reference the record (`shared/delete-guards.generated.ts`, `crouton-codemod.mjs --delete-guards`; since crouton 0.2 `beforeWrite` also runs on delete (`ctx.op === 'delete'`, `data` undefined), after this interceptor; every `beforeWrite` must handle `data === undefined`, #30). [10.5]
- `main.ts` logs unhandled rejections (a disallowed `?filter=` field used to kill the process, #28).
- Blank NOT NULL strings: wrap the resource's hooks in `withBlankStrings([...fields])` (`shared/blank-strings.ts`) or the edit form can never save (#27).

## Select vs autocomplete
- Every lookup uses autocomplete (server-side search), whatever its size, because select doesn't work on integer FKs.

- **Every table needs one non-relation column** (CROUTON-ISSUES #36): with only relation columns crouton renders rows without columns. `tools/crouton-codemod.mjs --layouts` (`ensureScalarTableColumn`) puts the primary key first in such tables, also in sub-tables (ID column). Check: every `GET /api/<r>/schemas` has `.schemas.table.ui.elements | length > 0`.

## Sidebar [0.11]
- `tools/sidebar-map.json` is the single source (resource → group/position/label), applied by `crouton-codemod.mjs --sidebar`.
- Concept groups are at positions 1–6. Admin groups are at position 50 and up.

## Checks
- `pnpm exec crouton validate` after every resource change.
- `pnpm typecheck` (backend: `tsc -p tsconfig.typecheck.json`; the frontend has no typecheck — vue-tsc is not installed) and `pnpm lint` must exit 0. [10.0, 10.1]
- Regeneration drill: `crouton update resources --skip-pull --yes` + `node tools/crouton-codemod.mjs --all` → `git diff` empty. [10.2]
- `tools/smoke.sh` (backend up): every resource lists + reads with 200.
