# EVWRIT crouton — project conventions

Read this before changing any resource. Evidence for every rule is in `TASKS.md` → `## Log` (spike numbers in brackets). Crouton bugs we work around are listed in `CROUTON-ISSUES.md`.

## Regeneration
- Only run `pnpm exec crouton update resources --skip-pull --yes` (in the node container). It keeps existing columns and hand edits and adds new relation columns. Review `git diff` afterwards. [0.3, 0.7]
- Never `db pull` without re-applying the hand-added Prisma relations marked `// EVWRIT: relation added by hand` in `prisma/default/schema.prisma` (text.archive, text.textProject, text.textTranslation, archive.text, textProject.text, textTranslation.textRef). [0.7]
- After regeneration run `node tools/crouton-codemod.mjs --all`, then `pnpm exec crouton validate`. The codemod is idempotent. [0.11]
- After loading a new DB dump run `db/sql/sync-sequences.sql`, because the dumps leave id sequences behind. [0.6]

## Lookup (many-to-one) fields = searchable dropdown [0.4]
- **FK column** (e.g. `eraId`): no `relation` key. Use `fieldInput: {type:"autocomplete", options:{resource:"/<target>/resource.json", labelKey:"name", valueKey:"<targetPk>", storeValue:true, clearable:true}}` with `hiddenInTable/hiddenInView`.
- **Relation column** (e.g. `era`): `relation{manyToOne, resource:"../<target>/resource.json", foreignKey, displayKey}`, `displayKey`, `hiddenInForm`. Add it to `findAll/findOne.include`. It shows the label in tables and views.
- **Target lookup**: needs `operations.findAll.search:["name"]` (otherwise `?q=` returns 500). Its `hooks.ts` must re-export `shared/lookup-hooks.ts` (eq-filter fix), or use `withIdAlias(...)`, which includes that fix.
- Don't use `select` (it renders a number box) or `relation` on the FK column (the control silently doesn't render).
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

## Ids [0.8]
- These tables have no id default: text, level, attestation, ancient_person, location, archive, agentive_role, communicative_goal, greek_latin, level_category, object, production_stage, generic/layout_text_structure(+_annotation). For them, compose `withIdAlias(pk, withNextId(model, pk))`, which gives max+1 per process.

## Layout and screen use [0.13, 0.14]
- **Core concepts** use `layout.view/form.container.mode:"page"` (full width), with explicit `layout.form`/`layout.view` sections and a short `layout.table`.
- **Modals** are 85vw via `apps/frontend/src/style.css`.
- **Related concepts** go at the bottom of both view and edit layouts as sub-tables. A related chip opens that concept's view modal; there are no page links, because crouton can't route to a record.
- **Custom layout components** get no props. They read the record id from `useRoute().query.id` (page mode). To edit another resource from custom code, use `apps/frontend/src/lib/edit-modal.ts` `useEditModal()`. [0.9]

## Select vs autocomplete
- Every lookup uses autocomplete (server-side search), whatever its size, because select doesn't work on integer FKs.

## Sidebar [0.11]
- `tools/sidebar-map.json` is the single source (resource → group/position/label), applied by `crouton-codemod.mjs --sidebar`.
- Concept groups are at positions 1–6. Admin groups are at position 50 and up.

## Checks
- `pnpm exec crouton validate` after every resource change.
- `pnpm typecheck` is broken in the scaffold (task 10.0). Until it's fixed, run `cd apps/backend && npx tsc --noEmit | grep -E 'src/app/(shared|resources/[^/]+/hooks)'`, which must print nothing, and for the frontend `npx vue-tsc --noEmit | grep -E 'src/(lib|components)'`.
