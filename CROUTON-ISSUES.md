# Crouton core issues found while building EVWRIT

Only clear bugs or clearly missing functionality/APIs in the published packages
(`@ghentcdh/crouton-*` 0.1.0, `@ghentcdh/create-crouton` 0.1.0). Each entry has the
evidence and the local workaround. Before filing, check against the issues already
filed from this project (GhentCDH/crouton #539–#549).

| # | Package | Kind | Summary | Workaround here | Filed |
|---|---|---|---|---|---|
| 1 | crouton-vue ↔ crouton-api | bug | Autocomplete label lookup sends `?filter=<valueKey>:<v>:eq`, but the API's `Operator` list has no `eq` (only `equals`, `in`, …). `parseFilterString` then treats `1:eq` as a `contains` value → Prisma error → 500 on Int columns. Effect: every autocomplete shows the raw id ("1") instead of the label. Also `equals` passes the value as a string (no number coercion, unlike `gt`/`lt`), so `eraId:1:equals` also 500s. | `shared/lookup-hooks.ts` beforeFindAll rewrites `f:v:eq` → `f:[v]:in` | |
| 2 | crouton-vue | bug | `RelationControlRenderer` (`Mc` in ResourceTable-*.js) decides "new record" with `!formValues.id`, i.e. a hard-coded `id` field. Resources whose PK is not called `id` (e.g. `textId`) always show "Create first the main object to manage the relations." and never render sub-tables. Should use the resource's `idField`. | `shared/id-alias.ts` `withIdAlias(pk)` adds `id` in afterRead and strips it in beforeWrite | |
| 3 | crouton-core | bug / docs mismatch | Documented manyToOne pattern (`relation` + `fieldInput.type:"autocomplete"` on the FK column, 2.resources/relations.md) does not render: `buildView` drops relation columns from the form data schema (`.filter(c => !isRelation(c))`), so JSONForms finds no schema for the control and renders nothing, silently. | FK column without `relation`, `fieldInput.autocomplete` with `options.resource:"/<target>/resource.json"`; separate relation column for display | |
| 4 | crouton-vue | bug | `fieldInput.type:"select"` on an integer FK renders as a number spinbox: the select tester ranks 11, the integer tester 12. | use `autocomplete` | |
| 5 | crouton-api | bug | `?q=` on a resource without `operations.findAll.search` returns 500 instead of ignoring the param or returning 400. Autocompletes always send `q`. | add `findAll.search` to every lookup | |
| 6 | crouton-api | bug | Sub-resource hooks in `<parent>/hooks/<child>.ts` (documented in 2.resources/hooks.md) are not invoked for sub-resource create. The child's own `<child>/hooks.ts` is. | put hooks in the child dir | |
| 7 | crouton-vue | missing | Errors from a sub-resource create (e.g. 409 with a message) are not shown in the create dialog; it just stays open. | — | |
| 8 | crouton-vue / core | bug | oneToMany relation in chips mode (default `fieldInput.type:"relation"`): `displayKey` is not passed to the control options, so chips render without labels. | `options.display:"table"` | |
| 9 | crouton-api | missing | Unhandled errors (Prisma errors behind a 500) are not logged, so the real cause is invisible in dev. | debugging via hooks/psql | |
| 10 | create-crouton | bug | Scaffolded `apps/backend/nodemon.json` runs `NODE_PATH=… tsx …` through `sh` without `exec`, so on reload the old server keeps port 3000 → `EADDRINUSE`, app stays on stale code. | `exec tsx`, `"signal":"SIGTERM"`, `"delay":1000` | |
| 11 | create-crouton | bug | `pnpm typecheck` fails on a fresh scaffold: Nx `@nx/js:typescript-sync` needs a root `tsconfig.json`; backend tsc errors `rootDir` vs `generated/` types and `title` not in `CroutonAppConfig`. | — (task 10.0) | |
| 12 | crouton-core docs | docs | `6.recipes/add-relation.md` and `4.frontend/modals-and-relations.md` still use removed syntax (`fieldInput.relationType`, `fieldInput.resource`, `display.customComponent`). | — | |
| 13 | crouton-vue | missing API / docs | No public way to open the edit modal for an existing record of another resource. Docs (4.frontend/modals-and-relations.md) show `useCrouton().openFormModal('book', { id: 42 })`, but `useCrouton()` has no `openFormModal`, and the exported `openFormModal(key, {data,onSuccess})` is create-only (title "Create …", always POSTs). | `apps/frontend/src/lib/edit-modal.ts` built on `JsonFormModalService` | |
| 14 | crouton-vue | missing | Layout component items (`{ "component": "X" }`) get no props: no record, no id, no form values. Custom view/form sections can't know which record they belong to (only via the route in page mode). | read `useRoute().query.id` | |
| 15 | crouton-vue | bug | Deep links `/crouton/<res>?id=<id>&event=view` (the URL crouton itself writes) do not open the record on a fresh page load. | — | |
