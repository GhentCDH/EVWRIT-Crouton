# Tasks: EVWRIT crouton — concept-centred interface with usable forms

**Goal:** Reorganise the EVWRIT admin from about 197 per-table resources into concept-centred screens (Text, Level, Person, Place, Archive/Project, Annotations, Text structure, Hands). Lookups become dropdowns or autocompletes, join tables become sub-tables with pickers, and annotations can be viewed and edited in their text context (±1 line).

**Done means:**
- The main sidebar shows only concept groups. Every other resource is still reachable under "Admin · …" groups.
- Every FK to a lookup is editable as a select (≤200 rows) or an autocomplete (more), and is shown by label. `tools/check-fk-wiring.mjs` reports 0 unwired FKs.
- Text, Level, Ancient person, Attestation, Location, Archive, Project and each annotation kind have a `layout.form` and a `layout.view` with named sections.
- The Text view shows keywords, languages, scripts, materials, places (written/found), images, URLs, collaborators, projects, translation, levels and people as editable sub-tables or pickers.
- The annotation-in-context list shows, for every annotation of a text, its lines plus one line before and after, the span highlighted, and attribute chips. Edit opens the per-kind form, and after saving the list shows the new values.
- The anchor locator classifies every selection as exact, relocated, line-range or unanchored. It has unit tests on synthetic fixtures and a read-only report over all selections.
- New Text, Level, Attestation, Ancient person, Location, Archive and GTS/LTS rows can be created from the UI (max+1 hook).
- `crouton validate`, `pnpm typecheck` and `pnpm lint` pass. The regeneration drill (`crouton update resources --skip-pull` + codemod) leaves `git diff` empty.
- `.claude/skills/crouton/project.md` documents the conventions.
- Screen real estate: tables, view pages and edit pages use the full content width (no narrow centred column); modals/pop-overs are ~85% of the viewport width (and tall enough to avoid nested scrolling). Checked on a 1440 px and a 1920 px wide window.
- Related concepts: every concept's view **and** edit page shows its related concepts underneath (sub-tables for one-to-many / link tables, linked chips or buttons for many-to-one), and each related item links to that concept's own view page.

**Stop and ask only when:**
- Any DB schema change is needed (FKs, sequences, defaults). Prepare the SQL file, don't run it.
- A spike shows a phase can't be done by config and needs a much larger custom component.
- `crouton update` rewrites `schema.prisma` renames or layouts in a way the codemod can't restore.
- Anything destructive is involved, or a failure can't be explained (e.g. the dev container keeps crashing after `down dev && rm -rf .nx/workspace-data && up -d dev`).

**Out of scope / constraints:**
- Published crouton packages only (0.2.0 final since 2026-12-02; rc.6 from 2026-11-27), never the local crouton source.
- No DB writes outside the app's forms. Verify with read-only `docker exec evwrit-pg psql -U postgres -d evwrit -c "select …"`. Delete test rows through the app.
- No hardcoded text or lookup ids, and nothing that depends on the 17 test texts. Pick ids with SQL. (Full QAS dump restored 2026-11-23, see Log.)
- Vocabulary clean-up: report only.
- No QAS-style faceted search.
- No offset rewriting, no create-from-selection (deferred).
- Custom code only where config can't do it: the in-context editor, the anchor locator, the id hook, and possibly Text–Project/Translation/Archive.
- Relation display on the relation column (#549). (Route = name, #548, is fixed in crouton 0.2; `annotatedText` keeps route = name.)

**Cross-cutting rules (apply in every concept phase 2–9):**
- Full width tables/pages, ~85% modals (0.13).
- A "Related" section under both the view and the edit layout of each concept, every related item linking to its concept (0.14). Each phase's verify step includes clicking through one related link.

**Side task (ongoing):** keep `CROUTON-ISSUES.md` up to date: only clear bugs / clearly missing functionality or APIs in crouton core, each with evidence and the local workaround (user request 2026-11-20).

**Conventions:**
- `X` = `docker compose -f compose.dev.yml run --rm node`.
- `R/` = `apps/backend/src/app/resources/`.
- `F/` = `apps/frontend/src/`.
- After each resource change: `X pnpm exec crouton validate`. After each code change: `X pnpm typecheck`.
- Commit at the end of each phase.

**Parallelism:**
- Phases 0 and 1 are sequential.
- Then 2, 3 and 4 can run in parallel.
- 7a/7b can run alongside 5 and 6.
- Dependencies: 5 needs 2+3; 6 needs 4; 8 needs 6+7; 9 needs 4+7.
- Each phase owns its listed resource files. `text/resource.json` belongs to Phase 5 only.

---

## Phase 0 — Foundations and spikes (sequential; results go in ## Log and project.md)
- [x] 0.1 `git init`, a `.gitignore` (node_modules, generated, .env, .nx), and a baseline commit. — verify: `git status` is clean
- [x] 0.2 Read the installed crouton docs inside the container (`node_modules/@ghentcdh/crouton-core/agent-docs`). Record:
  - which syntax 0.1.0 accepts: `relation`+`fieldInput.type`+`layout` vs the old `relationType`
  - the `hooks.ts` signature
  - whether `sidebarGroups` can be collapsed
  - what `parent` does
  - the frontend URL patterns

  — verify: findings in ## Log with doc paths
- [x] 0.3 Spike: does regeneration overwrite edits? On `R/era` and `R/text`, add a label, a relation, `lookup`, `layout.form` and `sidebar`. Run `crouton update resources --skip-pull`, then `git diff`. Also check `schema.prisma` renames and migrations. Write the regeneration rule into project.md. — verify: the surviving keys are recorded
- [x] 0.4 Spike: lookup select (text → era): `lookup.labels` on era, plus a manyToOne `relation` and `fieldInput.type:"select"`, plus `include`. — verify: the Era dropdown on the edit form of `min(text_id)`; save; `text.era_id` changes in psql; the table shows the name; revert
- [x] 0.5 Spike: large-lookup autocomplete (location, 3,288 rows) with server-side search. — verify: typing "Oxy" lists Oxyrhynchus in about 1 s, and the request is filtered
- [x] 0.6 Spike: many-to-many through an explicit join table (`text__keyword`): a oneToMany sub-table on text with a keyword select inside, and textId filled from the parent. Also try `type:manyToMany`. — verify: add/remove a keyword, the `text__keyword` row appears/disappears; a duplicate shows an error, not a 500
- [x] 0.7 Spike: relations with no DB FK (`text.archive_id`, `text__project.text_id`, `text_translation.text_id`) via a Prisma-only relation field. Confirm it creates no migration and survives regeneration. Fallbacks: user-approved FK SQL after an orphan check, or a custom component. — verify: decision recorded; `\d text__project` is unchanged
- [x] 0.8 Id hook: `apps/backend/src/app/shared/next-id.ts` (`pg_advisory_xact_lock(hashtext(table))` + `max(id)+1`), wired from `hooks.ts`. First check whether the create schema requires the id and whether `beforeWrite` runs before validation. Test on archive. — verify: create an archive in the UI, `max(archive_id)` +1; delete it through the UI
- [x] 0.9 Spike: custom component inside `layout.view` (does it receive the record id?), opening crouton's edit modal for another resource, and click/selection events in annotated-text 1.3.1. — verify: a throwaway Probe component; result in Log; Probe removed
- [x] 0.10 Spike: computed columns in `lookup.labels` (level label `title · L{n}`), and an autocomplete filtered by context. — verify: result plus fallbacks in Log
- [x] 0.11 Sidebar regrouping via `tools/crouton-codemod.mjs --sidebar`:
  - Concept groups: Texts (Text, Annotation workbench), People (Ancient persons, Attestations), Places, Archives & projects, Annotations (per layer), Text structure.
  - Admin groups: Vocabularies · Text & materiality / · People & levels / · Annotation layers, and Link tables & records.
  - verify: the sidebar at localhost:4200; `jq -r .sidebar.group R/*/resource.json | sort | uniq -c`
- [x] 0.13 Spike: full-width layout + 85% modals. Core concepts use `layout.view/form.container.mode:"page"`; check the page uses the full content width, otherwise add a scoped override in `F/styles` (daisyUI `.modal-box`/page container: `max-width: 85vw; width: 85vw` for modals, `max-width: none` for pages). Tables: `layout.table` with `density`, `pageSizes`, sensible column `width`s so no horizontal scrolling of key columns. — verify: screenshots at 1440 and 1920 px of a table, a view page, an edit page and a modal; the modal measures ~85% of the window width
- [x] 0.14 Spike: related concepts under view/edit with links. Confirm that a oneToMany relation column (sub-table) and a manyToOne relation (RelationButton/link) render on both the view and the edit page, and that a row/chip links (or opens) the related concept's view page. Fallback: a small `RelatedLinks` layout component. — verify: on a Location view, its texts list links to /crouton/text view; on a Text edit page, the era/archive show as links
- [x] 0.12 `.claude/skills/crouton/project.md`: relation pattern, select/autocomplete threshold of 200, regeneration rule, id hook, sidebar rule. — verify: the file exists and each item links to its Log entry

## Phase 1 — Vocabularies and lookup wiring (codemod)
- [x] 1.1 `--lookups`: on the 141 id+name lookups, set `lookup.labels:["name"]`, a title, search on name, and sort by name. — verify: `jq` count is 141
- [x] 1.2 Composite labels:
  - occupation: `nameGr (nameEn)`
  - greek_latin
  - agentive_role
  - communicative_goal: type / subtype
  - level_category: hyper › cat › sub
  - url: title
  - location: `name (TM id)`
  - archive

  — verify: spot-check the pickers
- [x] 1.3 `--relations`: wire every manyToOne FK from `schema.prisma` (select vs autocomplete based on `tools/lookup-sizes.json`), add includes, and unhide FKs. The misspelled `annotation_modality_for_id` is labelled "Modality form". — verify: `node tools/check-fk-wiring.mjs` reports 0; validate passes
- [x] 1.4 Idempotency: codemod ×2, update `--skip-pull`, codemod again. — verify: `git diff --stat` is empty
- [x] 1.5 Read-only `tools/sql/vocab-quality.sql` ('null', empty, case and near-duplicates). — verify: output goes under ## Discovered
- **BUG (fixed 2026-11-20, 11.7): nested sub-resource forms were unscoped.** Editing/viewing a concept inline from a parent's sub-table (Text → Levels → Edit; same for Person/Level → Attestations, Archive → Texts) renders the child's own sub-tables WITHOUT the parent filter: level 4825 under text 4769 shows all 20 text types, 291 attestations, 49 GTS (standalone level page: 1 / 7 / 3). Deleting there could hit other records. Not container-mode related (modal container same). Our `useEditModal` (top-level form def) IS scoped correctly (GTS annotations 0 vs 82). Fix candidates: open such children via useEditModal from a small list component, or hide Edit/View on those sub-tables. Crouton issue candidate.
- Fixed (10.3): blank NOT NULL strings ('' in text_edited on 16/17 texts, text_selection 1,432) made the edit form invalid → autosave silently did nothing. `shared/blank-strings.ts` (read ''→' ', write blank→''). Column `type` overrides are ignored for prisma resources (form schema from Zod + crouton-api `enforceRequiredMinLength`).
- 120 of 180 id sequences were behind max(id) in the test dump → every default-id insert failed (500). Fixed by `db/sql/sync-sequences.sql` (user-approved); must be re-run after the QAS dump.
- `pnpm typecheck` fails in the scaffold itself (Nx typescript-sync: no root tsconfig.json; tsc: rootDir vs generated types, `title` not in CroutonAppConfig). Baseline problem, not ours. Interim check: `cd apps/backend && npx tsc --noEmit | grep -E 'src/app/(shared|resources/[^/]+/hooks)'` must be empty. Fixing the scaffold typecheck = new task 10.0.
- Crouton UI does not show the 409 message from a sub-resource create (dialog just stays open). Candidate crouton issue / later custom toast.

## Phase 2 — Place (parallel)
Files: `R/location`, `R/locationRegion`, `R/region`, `R/locationType`
- [x] 2.1 Location form: Place (name, TM ID, type) / Regions sub-table / Texts sub-table (read-only: written/found/uncertain). — verify: add a region and check `location__region` in psql
- [x] 2.2 Location table: search on name and tmId, page size 50; create uses the id hook. — verify: "ZZ test" gets max+1; delete it
- [x] 2.3 Region view with a locations sub-table. — verify: locations are listed

## Phase 3 — Archive & Project (parallel)
Files: `R/archive`, `R/project`, `R/textProject`, `R/collaborator`, `R/url`
- [x] 3.1 Archive form and view (texts sub-table via 0.7, otherwise a computed count). — verify: create, edit and delete with psql checks
- [x] 3.2 Project view: texts via textProject. — verify: the count matches `text__project`
- [x] 3.3 Collaborator and Url forms with a texts sub-table. — verify: an edit shows up in psql

## Phase 4 — Person (ancient_person + attestation) (parallel)
Files: `R/ancientPerson`, `R/attestation`, `R/attestation{Role,Occupation,SocialRank,HonorificEpithet}`
- [x] 4.1 Ancient person form: Identity (name, alias, patronymic, TM ID, gender); label `name (TM id)`; search on 80k rows within about 2 s; id hook. — verify: search "Aurelius", edit the alias, check psql
- [x] 4.2 Person view: Attestations sub-table (text title, level, roles). — verify: a person with attestations lists them
- [x] 4.3 Attestation form:
  - Who & where: person and level autocompletes
  - Roles: sub-table
  - Social profile: age, education, domicile (autocomplete), graph type, hypertype, location type; occupation sub-table with is_overt/is_former/is_collective; social rank and honorific epithet sub-tables
  - Remarks
  - id hook

  — verify: add occupation γραμματεύς, `attestation__occupation` shows it; remove it
- [x] 4.4 Create an attestation from the person view with the person prefilled. — verify: the parent id is correct; delete it

## Phase 5 — Text form and view (needs 2+3; owns `R/text` + `R/text*` joins, `R/textTranslation`, `R/textFlags`)
- [x] 5.1 Metadata:
  - EVWRIT ID (read-only), TM ID, title, archive
  - text format + uncertain
  - keywords, languages, scripts, projects and collaborators sub-tables
  - revision status select (the `revisionStatus` string stays read-only)

  — verify: archive + keyword in psql
- [x] 5.2 Date row: year begin/end, era, date uncertain. — verify: year_end in psql
- [x] 5.3 Places: textLocation sub-table (location autocomplete; Written/Found/Uncertain). — verify: `is_written=true` row
- [x] 5.4 Content:
  - text (read-only by default, with a warning that offsets depend on it), apparatus, summary, content
  - translation as a one-row sub-form
  - lemmas and scrubbed text in a collapse

  — verify: add a translation; a second one gives a unique-constraint error, not a crash
- [x] 5.5 Materiality (collapse), grouped as on QAS:
  - production: material, form, writing direction, recto/verso/transversa, kollesis
  - dimensions: width/height + preservation status
  - layout: lines, columns, letters per line, interlinear space, margins, margin filler/writing, drawing
  - preservation state

  — verify: `text__material` in psql
- [x] 5.6 Images (autocomplete, 61k rows), URLs, social distance sub-tables. — verify: link and unlink an image
- [x] 5.7 Admin collapse: created/modified, textFlags one-row form, comment/note/remark, language counts read-only. — verify: needs_attention in psql
- [x] 5.8 Text table: EVWRIT ID, TM ID, title, era, years, revision status; search on title and tmId; row click opens the view page; create uses the id hook. — verify: "ZZ test text" gets max+1; delete it
- [x] 5.9 Move the join resources to Admin · Link tables. — verify: the sidebar Texts group shows only Text + Workbench

## Phase 6 — Level & socio-pragmatics (needs 4)
Files: `R/level`, `R/level{LevelCategory,CommunicativeGoal,AgentiveRole,GreekLatin,ProductionStage,Object}`
- [x] 6.1 Level form:
  - Level: text, number, attested
  - Text type: level_category sub-table
  - Communication: goal, Greek/Latin label, agentive role, production stage + uncertain, object
  - id hook

  — verify: `level__communicative_goal` in psql
- [x] 6.2 People section: attestation sub-table; "add" opens the Phase 4 form with the level prefilled. — verify: add/remove; `attestation.level_id`
- [x] 6.3 Levels sub-table on the Text view (column JSON handed to Phase 5). — verify: Text → Level → edit → back
- [x] 6.4 Level label `title · L{n}`. — verify: the attestation picker shows it

## Phase 7 — Annotations in context (7a/7b can run after Phase 1; 7c needs 0.9)
- [x] 7a.1 `apps/backend/src/app/shared/anchor.ts` `locate(text, sel)` → exact / relocated / lineRange / unanchored, plus lines before / span / after:
  - lines are split on `\x0B`, with the "N." prefixes stripped
  - relocation searches near line_number_start..end
  - empty text (handshift) → lineRange

  — verify: `X pnpm exec tsx --test …/anchor.spec.ts` on synthetic fixtures (exact, multi-line prefixes, off-by-one, re-edited, handshift, missing lines)
- [x] 7a.2 Read-only anchor report over all selections. — verify: the counts sum to `count(*) text_selection`; figures in Log
- [x] 7a.3 Extend `R/annotatedText/repository.ts` findOne: per annotation, return the kind, its edit resource and id, anchor, context lines, revision status, and generic attribute chips built from the Prisma DMMF relations. — verify: `curl localhost:4200/api/annotatedText/<id>` contains `context`, `anchor` and `chips`
- [x] 7b.1 Per-kind forms (parallel subagents allowed). Each has a read-only Selection header + Review (revision status, created/modified):
  - typography (sections)
  - morpho-syntax (one collapse per category, each a form/content/context grid)
  - orthography / lexis / morphology
  - language (codeswitching / bigraphism / other)

  — verify per kind: edit one vocab on `min(id)`, the FK changes in psql (lexis/morphology have no rows, so check the form renders only)
- [x] 7b.2 Annotation revision status (a string) as a select from the `revision_status` names, or an enum. — verify: psql
- [x] 7c.1 `F/components/AnnotationContextList.vue`:
  - previous line / span lines / next line with line numbers
  - the span highlighted in the QAS palette (typography red, orthography orange, language blue, syntax green, lexis pink, morphology brown, hands purple)
  - chips
  - layer toggles shared with AnnotatedTextViewer
  - revision filter
  - an anchor badge with the stored vs found text

  — verify: every annotation shown once; an unanchored id from 7a.2 shows the badge
- [x] 7c.2 Edit in place: the per-kind form opens in a modal (or a page with a return link); after saving, refetch the chips; clicking a span in the viewer scrolls to its list item. — verify: edit a morpho-syntax attribute; the chip updates and psql confirms
- [x] 7c.3 Workbench = annotatedText view (viewer + list), reachable in one click from the Text view. — verify: navigate there

## Phase 8 — Text structure (needs 6+7)
Files: `R/genericTextStructure(Annotation)`, `R/layoutTextStructure(Annotation)`
- [x] 8.1 GTS form: part, part number, level, components, preservation, comment, a Selection header, and a GTS-annotation sub-table; id hook. — verify: psql
- [x] 8.2 GTS-annotation form: type, subtype, standard form, attached to, attachment type, speech act, information status. — verify: psql
- [x] 8.3 LTS and LTS-annotation forms. — verify: psql
- [~] 8.4 (deferred by user 2026-11-20) Workbench Structure tab: part boxes per level tab, with Edit buttons. — verify: a text with GTS (chosen by SQL)

## Phase 9 — Hands (needs 4+7)
Files: `R/handshiftAnnotation`
- [x] 9.1 Handshift form:
  - hand number
  - scribe = attestation autocomplete (`person · role · level`), restricted to the same text by a filter or a `beforeWrite` check
  - the 14 handwriting vocabs, grouped

  — verify: set the scribe and check psql; another text's attestation is rejected
- [x] 9.2 Purple margin bar over the hand's line range in the workbench, which opens the edit form. — verify: visual check + the form opens

## Phase 11 — Functional review against the FileMaker forms (user request 2026-11-20)
Source: Outline "Filemaker info" (EVWRIT › Filemaker migration), 10 screenshots (Texts, Materiality, People, Base annotations, Levels, Text structure, GTSA, Handshift, Locations, Archives). Judged on function, not UX.
Covered: every DB-backed field on the People/attestation, Levels, GTSA, Handshift, Locations, Archives and Annotation screens has an editable control; Text metadata/date/content/translation/keywords/places/projects/collaborators/revision/created-modified; materiality fields incl. recto/verso/kollesis/margins/lines/letters; image measurements editable on Image.
Not in the migrated schema (nothing to build): person Arabic name/full name, kinship ("is the aunt of"), location IsLeuven/ShowLocation, archive TM id/type, communicative perspective, rhetorical status, TM metadata block (publ/lang/coll/prov — Trismegistos feed).
Gaps:
- [x] 11.1 **Papyrus view** (explicit requirement): the text's image(s) shown next to the text — Text page Materiality section and the workbench (FileMaker Materiality + Text structure screens), with zoom and thumbnails for several images. Images = `text__image` → `image.filename`; served by media.evwrit.ugent.be/image.php?secret=…&filename=…  → backend proxy route `/api/media/:filename` with the secret from `.env` (`EVWRIT_MEDIA_SECRET`, never committed, never sent to the browser). Needs the secret from the user.
- [x] 11.2 Image measurements panel beside the image (height, width, MT/ML/MB/MR, line height, interlinear space from `image`) with "copy to text" (FileMaker "Copy" button) → patches text width/height/margins/interlinear space.
- [x] 11.3 People on the Text page: all attestations of all levels (person, role, level) like the FileMaker Persons box; add goes via level.
- [x] 11.4 Level summary in the Text page Levels table: text type › subtype, communicative goal, agentive role, production stage per level (FileMaker shows these on the Text screen).
- [x] 11.5 External links: Trismegistos (text tm_id, person/location TM ids), papyri.info, public EVWRIT text page — link buttons/chips.
- [x] 11.6 Annotation modal context: text title, level type/goal, era, archive (FileMaker Annotations screen right column), read-only.
- [x] 11.7 Fix nested sub-resource bug (see Discovered) — needed before 11.3/11.4 add more nesting.
- [~] Deferred/out of scope (confirm): structure workspace with TM word list + "Create body/Create/Special" and create-from-selection (= 8.4 + deferred create-from-selection); annotation bulk tools (Search & Replace, Delete all found, Count).

## Phase 10 — Final verification
- [x] 10.0 Make `pnpm typecheck` work (root tsconfig for Nx sync, rootDir/paths for generated types, CroutonAppConfig title) — verify: exit 0
- [x] 10.1 validate + typecheck + lint pass
- [x] 10.2 Regeneration drill: update `--skip-pull` + `codemod --all` → `git diff --stat` is empty
- [x] 10.3 Walkthrough in the research order (metadata/people → levels → materiality → structure → hands → annotations) on a text chosen by SQL, with psql per step; tick Done-means with evidence in the Log
- [x] 10.4 Dump-readiness: no hardcoded ids (grep), and the anchor report and id hook make no 17-text assumptions
- [x] 10.5 Review delete on core concepts (FK NoAction); propose disable or confirm under Blocked on user

## Discovered
- `text__project.text_id`, `text_translation.text_id` and `text.archive_id` have no FK and no Prisma relation (0.7).
- Text has both `revision_status_id` and a `revision_status` string; annotations have only the string.
- `prisma/default/schema.prisma.bak` exists; keep it.
- Attestation has `location_type_id`.
- Polish (not blocking): a freshly created sub-table row shows the plain lookup label ("Oxyrhynchus") until reload, because composite/included labels are added in afterRead/afterFindAll, not on the create response; sub-tables under Text repeat a "Text" column (parent chip) — could be hidden per sub-table.
- Deferred: create annotation from a selection; "fix anchor" offset rewriting; vocabulary merges.

- Vocab quality (1.5, test DB, pure id+name vocabularies): `annotation_word_class` has a literal "null"; `archive` has "Theophanes" twice. Near-duplicate/typo detection (levenshtein) needs the `fuzzystrmatch` extension = schema change → not done; ask if wanted. Output: `tools/sql/vocab-quality.out.txt`.

- 8.4 (Structure tab with part boxes per level, like QAS) NOT built: generic/layout structure parts show as gutter bars in the viewer and as cards (part, number, components chips) in the in-context list, each editable. A dedicated box view is a bigger custom component → ask the user whether it is wanted.

## Blocked on user
- (resolved 2026-11-20) 10.5 delete guard approved by the user (as an interceptor) and built — see Log.
- (resolved 2026-11-20) Sequence sync approved and run: `db/sql/sync-sequences.sql` (133 sequences; idempotent; re-run after every dump).
- 0.7 FK constraints, only if the Prisma-only relation fails.

## Unconfirmed
- sidebar collapse, `parent`, layout component props, modal from a custom component, computed lookup labels, filtered autocomplete, hook order vs validation, annotated-text selection events. These are resolved by 0.2 and 0.8–0.10.

## Log
- User request 2026-11-20: full screen real estate for tables/view/edit, pop-overs ~85%; related concepts shown under view/edit pages with links → Done means + 0.13, 0.14 + cross-cutting rules.

- 0.1 git init + baseline commit ddc3541 (.nx/ added to .gitignore).
- 0.2 Docs (crouton-core 0.1.0 agent-docs, copied out of the container): the new syntax is current — `column.relation{resource,type,foreignKey,name,displayKey,sort}` + `fieldInput.type` (autocomplete|select|relation|custom) + `layout.{form,view,table}`; `relationType`/`display`/`modalSize` are removed (2.resources/relations.md, layout.md). Root `lookup{labels[],separator}` sets the dropdown label (resource.schema.json). `sidebarGroups` only has label+position (no collapse option; groups render as collapsible sections). `parent` is only valid on kind:"custom". Hooks: `hooks.ts` default-exports {beforeWrite(data,ctx{prisma,op,id,parent}),afterWrite,afterRead,beforeFindAll,afterFindAll}; beforeWrite gets the *validated* payload (2.resources/hooks.md). Frontend: `useCrouton().openFormModal(resource,{id})`, `RelationButton`, `RelationInline` (4.frontend/modals-and-relations.md). Layout component items `{component}` resolve from customComponents. `crouton update resources` is interactive per resource (keep/overwrite/merge); `--yes` accepts recommended; `--dry-run` exists; custom resources are ignored (5.tooling/cli.md). crouton.json `autoSave` defaults to true: forms save as you edit.
- 0.3 `crouton update resources --skip-pull --yes` (all models) and `--dry-run --models era,text`: "Everything is up to date — nothing to write"; hand edits (lookup, fieldInput, relation, operations, hooks.ts) survive; schema.prisma untouched. Rule: regenerate only with `--skip-pull --yes`, review `git diff`.
- 0.4 Lookup dropdown pattern that WORKS (verified on text 60: Era changed to Hellenistic → era_id=2 in psql, reverted → 1; form opens showing "Roman period (I-III AD)"):
  - FK column (e.g. `eraId`): NO `relation` key; `fieldInput: {type:"autocomplete", options:{resource:"/era/resource.json", labelKey:"name", valueKey:"eraId", storeValue:true, clearable:true}}`, hiddenInTable/hiddenInView.
  - Relation column (`era`): `relation{manyToOne, foreignKey:"eraId", displayKey:"name"}`, `displayKey`, hiddenInForm; add to findAll/findOne include → label shown in table/view.
  - Target lookup: `operations.findAll.search:["name"]` (else `?q=` → 500) + `hooks.ts` re-exporting `apps/backend/src/app/shared/lookup-hooks.ts`.
  - Does NOT work: `relation` on the FK column (relation columns are excluded from the form data schema → control silently not rendered); `fieldInput.type:"select"` (loses to the integer renderer, rank 12 vs 11 → plain number box); `options.resource:"../era/resource.json"` (frontend fetches it as a URL).
  - Crouton bug worked around: crouton-vue resolves the current label with `?filter=eraId:1:eq`, crouton-api has no `eq` operator → falls back to `contains` on an Int → Prisma 500. `lookup-hooks.ts` beforeFindAll rewrites `f:v:eq` → `f:[v]:in`. (Candidate crouton issue.)
- Dev loop fix: nodemon `exec` now uses `exec tsx` + `signal: SIGTERM` + `delay`, so hot reload no longer leaves the old server on :3000 (EADDRINUSE). Verified: 3 reloads, 0 errors.
- 0.5 Location (3,288 rows) autocomplete on textLocation.locationId with the 0.4 pattern: typing "Oxy" lists Oxyryncha/Oxyrynchos/Oxyrynchites/Oxyrhynchus in ~0.6 s via server-side `?q=` (API ~20 ms); current value shows as "Egypt". Needs `findAll.search:["name"]` on the target.
- 0.6 Many-to-many through explicit join table (text__keyword) WORKS as a oneToMany sub-table, verified on text 60: added "Jar" → POST /api/text/60/textKeyword 201 → row (18,60,4) in psql; duplicate → 409 "This keyword is already linked."; deleted via table trash + "Ok" → row gone. Recipe:
  - Parent (text): column `textKeyword` = `relation{oneToMany, resource:"../textKeyword/resource.json", foreignKey:"textId"}` + `fieldInput{type:"relation", options:{display:"table"}}` (chips mode shows no labels — options.displayKey is not passed through); `findOne.include += textKeyword`. Parent needs `hooks.ts` = `withIdAlias('<pk>')` (shared/id-alias.ts): crouton-vue's relation control checks `formValues.id` (hard-coded) → without it "Create first the main object…". With an explicit `layout.form`, the PK must be in the layout too (read-only item).
  - Child (textKeyword): FK to the lookup wired with the 0.4 autocomplete pattern; parent FK `textId` hidden but creatable; `textKeyword/hooks.ts` = `childOf('textKeywordId','textId',{model:'textKeyword', uniqueWith:['keywordId'], label:'keyword'})`. Sub-resource hooks in `text/hooks/textKeyword.ts` were NOT loaded; the child's own `hooks.ts` is.
  - Page mode: `layout.view/form.container.mode:"page"` gives full-width pages (part of 0.13). The URL `?id=&event=view` does not open a record on direct load.
  - `type:"manyToMany"` not tried: Prisma has no implicit m2m here (explicit join models), so it does not apply.
- 0.7 FK-less relations WORK via Prisma-only relation fields (no DB change: `information_schema` FKs on text__project/text_translation unchanged = only `project_id_fk`): added `Text.archive/textProject/textTranslation`, `Archive.text`, `TextProject.text`, `TextTranslation.textRef` in schema.prisma (marked "EVWRIT: relation added by hand"). `crouton update --skip-pull --yes` then added the relation columns (keeps existing ones), and a second run is a no-op, so the hand relations survive regeneration (they would NOT survive a `db pull` — never pull without re-applying). Orphan check: 0 for all three. Verified on text 60: Archive autocomplete shows "Pakysis priest", Projects sub-table shows "ERC (main corpus)". Generated `textTranslation` relation type is `oneToOne` (not in the docs) → check rendering in 5.4.
- 0.8 Id hook WORKS: `apps/backend/src/app/shared/next-id.ts` `withNextId(model, idField)` = max(DB max, last id issued by this process)+1 (no DB lock; single backend process; user chose plain max+1). The idField is not in the create schema, so validation passes and beforeWrite fills it. Verified: "ZZ test archive" created via UI → archive_id 1001 (max was 1000); deleted via UI → 0 rows. Compose hooks as `withIdAlias(pk, withNextId(model, pk))`.
- 0.9 Custom components (throwaway Probe, now removed):
  - A layout `{component:"X"}` item receives NO props and no JSONForms context (`inject('jsonforms')` = null). In page mode the record id is in the route (`useRoute().query.id`, with `event=view|update`), so layout components read it from there and fetch their own data.
  - `useCrouton()` has no `openFormModal` (docs are wrong); the exported `openFormModal(name,{data,onSuccess})` is create-only. Built `apps/frontend/src/lib/edit-modal.ts` `useEditModal()(resource, id)` on the exported `JsonFormModalService.openModal` + `getFormDefById`; it PATCHes only the form-schema fields. Verified: era 1 renamed to "… ZZ" via the modal → psql shows it; renamed back → original.
  - @ghentcdh/annotated-text 1.3.1 events: mouse-enter, mouse-leave, click, double-click, annotation-edit--start/end/move/cancel, annotation-create--start/end/move (create-from-selection is possible later; deferred by user).
- 0.10 Computed labels: crouton `computed` columns FAIL on this schema (`main."levelId"` instead of `main.level_id` → Prisma raw-SQL error, value null) and `search` on a computed or dotted (`text.title`) column is rejected/ignored. Workaround `apps/backend/src/app/shared/computed-label.ts` `withComputedLabel({table,pkColumn,pkField,expr})`: one batched SQL per list page (afterFindAll) + per record (afterRead findOne). Verified: /api/level → "p.col.4.88 · L1"; /api/level/23 → same. Pickers then use `labelKey:"label"`. Search for such pickers must use a real column (level: `attestedInText`) or a filter.
  Filtered autocomplete: `fieldInput.options.uri` supports `{form.<path>}` and `{q}` placeholders (crouton-vue `Rs`), e.g. `/attestation?filter=levelId:[{form.levelId}]:in&q={q}` (use `:in` with a JSON list; `equals` breaks on Int). Trade-off: the `uri` variant has no fetchByValue, so the current value shows as a raw id → prefer `resource` + server-side guard (beforeWrite check) unless filtering is essential.
- 0.11 Sidebar regrouped by `node tools/crouton-codemod.mjs --sidebar` from `tools/sidebar-map.json` (one-off generator `tools/gen-sidebar-map.mjs`; edit the map by hand from now on). Groups: Texts 3 (Texts, Annotation workbench, Levels), People 2, Places 2, Archives & projects 3, Annotations 7, Text structure 4, Admin · Vocabularies text & materiality 17 / people & levels 22 / annotation layers 107, Admin · Link tables 24, Admin · Records 6 (from GET /api/_app/layout). Second run: 0 files changed; validate 0 issues. Admin groups render expanded: crouton has no "collapsed by default" option (CROUTON-ISSUES #19).
- 0.13 Screen real estate: page mode (`layout.view/form.container.mode:"page"`) uses the full content width (text edit page verified). Modals: crouton renders `.modal-box … max-w-sm w-[50vw]` (384 px at 1247 px = 31%); `apps/frontend/src/style.css` now sets `.modal .modal-box:has(form){width:85vw;max-width:85vw}` → measured 1060/1247 px = 85%; the delete confirm (no form) stays 384 px; delete cancelled, era count unchanged (3). Wide tables (Text has ~70 columns) are fixed per concept with `layout.table` items in phases 2–9 (only key columns, `pageSizes`, `density`).
- 0.14 Related concepts: what crouton gives for free and is used as the standard:
  - one-to-many / link tables → `fieldInput:{type:"relation", options:{display:"table"}}` sub-tables at the bottom of view AND edit layouts (Keywords, Projects on Text verified); each row has view/edit/delete.
  - a related record shown as a chip (RecordCell, e.g. "ERC (main corpus)" in the Projects sub-table, Era/Archive in tables) opens that concept's view modal with an Edit button = the "link to the concept".
  - NOT possible: linking to a concept's own page by URL — `/crouton/<res>?id=&event=view|update` never opens a record (fresh load or in-app pushState; CROUTON-ISSUES #15), and in page mode the table "View" button opens the edit page (`event=update`; #20). So related links open modals; the edit page doubles as the view page for page-mode concepts.
  - Fallback if the user wants real page links: a `RelatedLinks` layout component (route id → fetch → chips that open view modals / push routes). Not built yet.
- 0.12 `.claude/skills/crouton/project.md` written (regeneration, lookup + sub-table recipes, ids, layout, sidebar, checks), each rule pointing to its spike entry. Phase 0 complete.
- Phase 1 (lookups) via `node tools/crouton-codemod.mjs --all` (+ `tools/prisma-model.mjs` parser, `tools/codemod-config.mjs` label rules):
  - `--lookups`: 160 FK-target resources get `lookup.labels`, `findAll.search/filter` on real columns; every back-relation column gets `relation{…, embed:false}` — before this `/api/gender` returned 8.3 MB (each gender embedded its 3.6k–68k persons), after: 202 bytes.
  - `--relations`: all 221 manyToOne FKs: 186 editable autocompletes + label display relation columns + includes; 35 deliberately hidden (11 annotation `textSelectionId` anchors read-only; 24 link-table parent FKs, creatable). `node tools/check-fk-wiring.mjs` → unwired: 0.
  - `--hooks`: 191 generated `hooks.ts` = `withIdAlias(pk[, withNextId][, withComputedLabel])` (marker line; hand-written kept: archive, level, text, textKeyword, textProject; text now also has withNextId).
  - Composite labels verified via API: occupation "Grammateus (secretary)", agentiveRole "Father (writing to son) (Family (writing to family))", communicativeGoal "making a request / to arrest someone", levelCategory "LAW › Contract › Lease", ancientPerson "Aurelius Isidoros (TM 41755)" (search over 80k in 0.04 s), location "Oxyrynchos (TM 1524)", attestation "Aurelius Didymus · receiver · bgu.1.321rpdupl L1", GTS "Body 1 · bgu.1.321rpdupl".
  - Smoke test (`/tmp/smoke.sh` → move to tools in 10.x): list + first record of all 197 resources → 200, none >300 kB or >2 s; status.json resourceErrors 0.
  - UI: attestation edit form shows 8 labelled dropdowns (Level "bgu.1.321rpdupl · L1", Ancient Person "Aurelius Didymus (TM 34854)", Domicile "Arsinoiton Polis", …).
  - 1.4 drill: `crouton update resources --skip-pull --yes` → "nothing to write"; codemod --all → 0 changes; `git diff` empty.
- Codemod additions: link tables get generated `childOf(pk, parentFk, {model, uniqueWith, label, parentRoute})` hooks (24); parent FK back-fill only under its own parent route (a link table can be a sub-table of two parents, e.g. textLocation under text and location); `SUBTABLES` in `tools/codemod-config.mjs` declares which back-relations are editable sub-tables (text, location, region, archive, project, collaborator, url, ancientPerson, attestation).
- Phase 2 Place: Location page (page mode): ID / Name / TM ID / Default type row + Related: Regions sub-table and "Texts (written / found here)" sub-table (text title chips + Written/Found/Uncertain). Verified on Oxyrynchos (1524): 4 texts listed (sb.16.12994, p.oxy.16.2058, basp.47.71, sb.16.13003); added region "Arabia" via the sub-table → appeared (sequence moved 3147→3148), deleted via trash+Ok → only Aegyptus left. Created "ZZ test location" → POST 201 with locationId 45425 = max 45424 + 1 (withNextId); deleted via UI → 0 rows. Region page with Locations sub-table; Location table: name/TM ID/default type, page size 50, compact, row click = edit. `layout.table` item `label` is ignored by crouton → labels live on columns.
- Layouts now live in `tools/layouts.mjs` (LAYOUTS + COLUMN_LABELS), applied by `crouton-codemod.mjs --layouts` (merged per context, idempotent).
- Phase 3 Archive & Project: Archive / Project / Collaborator / URL pages (page mode: ID + name/title/url, Related sub-tables of texts). Verified: Project "ERC (main corpus)" lists 6 texts = psql `count(*) from text__project where project_id=3` = 6; Archive "Pakysis priest" (165) → Texts sub-table with compact Text columns (EVWRIT ID, TM ID, Title, Era, Year begin/end) and /api/archive/165/text → bgu.1.321rpdupl; URL 1 title edited via the page (autosave) → psql "Papyri.info ZZ", reverted → "Papyri.info". Archive create/delete with max+1 id already verified in 0.8. Text table now compact (6 key columns).
- Phase 4 Person:
  - Ancient person page: ID / Name / Alias / Patronymic / TM ID / Gender + Related Attestations (person + level chips). Person list (80k) page of 50 sorted by name: 0.16 s. Alias of 2325 set via page → psql "ZZ alias" → cleared → NULL.
  - Attestation page: sections Who & where (Person, Level, Hypertype), Social profile (education, age, graph type, domicile, domicile type, 3 occupation flags), Remarks, Related Roles / Occupations / Social rank / Honorific epithets. Added "Grammateus (secretary)" to attestation 5 → psql row 18; deleted → only Strategos left.
  - Create from the person page: sub-table Add → POST /api/ancientPerson/2325/attestation 201 → attestation 114866 (= max 114865 + 1) with ancient_person_id 2325 set server-side and level 4116 (p.gen.2.1.74 · L1); deleted via UI → 0 rows.
  - New shared hooks: `included-labels.ts` (computed labels on included many-to-one objects, generated by the codemod for every FK to a composite-label target, also in link-table childOf) → chips like "bgu.1.321rpdupl · L1", "Aurelius Didymus (TM 34854)" without loading whole nested records (attestation rows 8.7 kB → 0.9 kB). `qAsFilter` in lookup-hooks: Level pickers search the text title (`?q=p.gen` → "p.gen.2.1.74 · L1").
  - Codemod: nullable booleans get `fieldInput.defaultValue: null` (crouton otherwise shows `invalid_union` on an untouched checkbox and disables Create).
  - Parent FK is not prefilled in the sub-table create form (crouton has only $now/$today/$user tokens) but crouton sets it server-side on create → fine.
- Phase 5 Text page (layouts.mjs): sections Identification (EVWRIT ID, Title, TM ID, Archive, Revision status, Format, flags), Date (year begin/end, era, uncertain), Content (edition text, apparatus, summary, content, remark, comment, note, inventory, archaeological context), collapses Materiality (recto/verso/…, dimensions + preservation, kollesis, lines/columns/letters, margins, filler/writing/drawing, statuses, auto counts read-only) and Admin & derived data (created/modified, legacy revision text, language counts, lemmas/edited/scrubbed read-only); related: Levels & people, Places, Classification (keywords, projects, languages, scripts, social distance, collaborators), Materiality lists (material, form, writing direction, preservation state), Images & links, Translation & flags. /api/text/60: 15 kB, 0.23 s.
  - Verified on text 60: Year end 216→217 and Archive → "Apollonios strategos" (psql 217|19), both reverted (216|165). Second translation → 409 "This record already has a translation." (one-per-parent childOf generated for FK columns marked @unique: textTranslation, textFlags; their parent FK hidden). Flags created with needs attention → psql (1,60,t,f) → deleted → 0.
  - Create: "ZZ test text" → POST /api/text 201, textId 350761 = max 350760 + 1, derived fields '' → deleted via UI (0 left, 17 texts).
  - Edition text is editable on create and locked afterwards (`disabledWhen: {field:'textId', exists:true}`) because annotation offsets depend on it. Derived NOT NULL fields (lemmas/edited/scrubbed/apparatus) default to ' ' in the form (crouton adds minLength 1 to non-null strings and hides the error in collapsed sections) and the text hook stores '' (create only; updates never fill missing fields).
  - Codemod: explicit `type` for every non-FK Int/Float/Boolean column (sub-resource schemas otherwise typed them "string"/minLength 1 → Save never enabled); booleans default to the DB default (or null). COLUMN_PROPS in layouts.mjs for column data rules.
- Phase 6 Level page: ID / Text (picker) / Level number / Attested in text; groups Text type & ancient label (level category "ADMINISTRATION › Petition › Petition", Greek/Latin label), Communication (communicative goal, agentive role "Citizen (writing to official) (Subordinate …)", production stage + uncertain, objects + amount/action), People (attestations sub-table, add creates an attestation under the level), collapse Generic structure. Text page has the Levels sub-table (6.3). Level label "title · L{n}" (6.4) in all pickers/chips; level pickers search by text title. Verified on level 694: added "thanking someone" → psql row 6313; deleted → only "making a request" left. Friendly resource titles for link/concept resources (TITLES in layouts.mjs) → sub-table headings/dialogs "Communicative goal", "Text type", "Keywords", …
- 7a Anchor locator `apps/backend/src/app/shared/anchor.ts` `locate(text, sel)` → exact | approximate | relocated | lineRange | unanchored + context lines (span ±1 line, per-line highlight). Statuses: exact (stored offsets reproduce the string, with or without "N." prefixes), relocated (exact string within ±5 chars, or found in prefix-stripped / raw / separator-joined text, nearest to stored line+offset), approximate (string at stored offsets ≥ 0.75 Levenshtein-similar: editorial normalisation like "-___?-" vs "-ca.?-", underdots vs spaces), lineRange (empty text: handshifts), unanchored. 11 unit tests on synthetic fixtures pass (`npx tsx --test apps/backend/src/app/shared/anchor.spec.ts`). Report (`tools/sql/anchor-export.sql` + `tools/anchor-report.ts`, read-only) over all 1531 selections: exact 861, approximate 171, relocated 214, lineRange 21, unanchored 264 (213 of them in text 55063, re-edited after annotation). Added status `approximate` to the plan.
- 7a.3 `annotatedText` findOne now returns `annotationList.items[]` {key, kind, resource, recordId, status, storedText, found, lineStart/End, lines (context), chips, revisionStatus}; chips built generically from the Prisma DMMF many-to-one relations of each annotation kind (e.g. "Case Form: Dative", "Case Content: Recipient/addressee"); viewer highlights now use the located span. /api/annotatedText/60: 122 items, 174 kB, 0.29 s.
- 7c `AnnotationContextList.vue` (+ shared `lib/annotation-layers.ts`: QAS palette, layer toggles shared with the viewer, selected key): one card per annotation with layer colour, #id, line range, anchor badge (approximate/relocated/lineRange/unanchored with stored-vs-found tooltip), revision badge, the span lines (max 4, "… n more lines") plus 1 line before/after with the span highlighted, attribute chips, Edit. Filters: revision, anchor status. Clicking an annotation in the viewer scrolls to its card. Edit = `useEditModal()` (85% modal) → after save the card reloads. Verified on text 60: orthography #152969 Prescription licensed → unlicensed: chip updated without page reload, psql 1→2, reverted → 1. Mounted on the workbench (annotatedText page; read-only form layout) AND embedded on the Text page as collapse "Annotations (in context)" (`TextAnnotations.vue`, reads ?id) → 122 cards on text 60.
- 7b Per-kind annotation forms generated from the columns (`annotationForm()` in layouts.mjs): syntax grouped Coherence/Complementation/Subordination/Relativisation/Modality/Aspect/Case/Clitic/Type (form/content/context side by side), language Codeswitching/Bigraphism/Other, typography/orthography/lexis/morphology attributes grid, handshift hand number + scribe; Review group (revision status, created/modified read-only); modal xl (1060 px). Revision status = select over the values in use (in progress / done / ? (delete)); the revision_status table holds unrelated junk. Verified on syntax #22205: set "done" → psql 'done' + badge; cleared → psql NULL (edit modal now sends null for cleared fields), other fields intact.
- Phase 8 Text structure: GTS / LTS forms (part, part number, level, components, preservation, comment + Related annotations sub-table) and GTSA / LTSA forms (parent part + all text-structure vocabularies) generated with `annotationForm()`; opened as 85% modals from the in-context list or from their admin lists. Verified: GTS #675 part number 1→2 via the workbench card (psql 2), reverted → 1, chips updated.
- Phase 9 Hands: handshift form grouped by handwriting feature (script type, formality, expansion, slope, curvature, connectivity, orientation, regularity, lineation, other attributes) + hand number + scribe (attestation picker, searchable by person name via `searchVia: 'ancientPerson.name'`, label "Gaius Iulius Agrippinus · receiver · p.gen.2.1.74 L1"). Server guard in handshiftAnnotation/hooks.ts: scribe must be attested in the same text → choosing Gaius (text 3984) for hand #17 (text 60) shows "The scribe must be attested in the same text (attestation 586 belongs to text 3984, this hand to text 60)." on the card; psql attestation_id stays 5. Hands render as purple gutter bars over their lines in the viewer; clicking one scrolls to its card (Edit there). Edit-modal errors (400/409 messages) are now shown on the card.
- Codemod hooks are composed inside-out (searchVia → included labels → computed label → next id → id alias); `searchVia` in LABELS lets pickers search through a relation.
- 10.0 `pnpm typecheck` exit 0: `nx.json` turns off the `@nx/js/typescript` inferred typecheck and the `@nx/js:typescript-sync` generator (needed a root tsconfig); backend has an explicit `typecheck` target `tsc -p tsconfig.typecheck.json` (rootDir `../..` so `generated/` types are inside; specs excluded); `title` dropped from the CroutonApiModule options (comes from crouton.json). Frontend has no typecheck (no vue-tsc installed) — out of scope unless asked.
- 10.1 `pnpm lint` 0 errors / 0 warnings (control-char regex → split/join, no non-null assertions, no unused destructuring), `pnpm typecheck` 0, `crouton validate` 0 issues, anchor spec 11/11.
- User decisions 2026-11-20: 8.4 Structure tab deferred (gutter bars + cards suffice); related concepts open view modals (no RelatedLinks component) — accepted outcome for that Done-means line.
- 5.3/5.5/5.6 clicked on text 60 (BrowserOS): Places → Add → location autocomplete "Oxyrh" → Oxyrhynchus + Written → Save → psql `text__location` (32, Oxyrhynchus, t,f,f), table shows ✓ under Written → deleted via trash+Ok → 4 rows. Materiality (lists) → Material Ostracon → psql row 18 → deleted → 1. Images & links → image autocomplete over 61,478 rows, "48845467" → 48845467_IPAP.jpeg in 0.6 s → psql (34, image 1) → unlinked → only 27594. Social distance Informal → psql row 12 → deleted → 1.
- 10.2 drill: `crouton update resources --skip-pull --yes` → nothing to write; `codemod --all` → 0 changes; git diff empty.
- 10.4 no hardcoded ids/titles in code (grep; only comments mention test titles); anchor report/next-id have no 17-text assumptions (anchor-export dumps all texts as one JSON — fine for the full corpus, but large). `tools/smoke.sh [base]`: 197 resources, 0 failures, 6.7 s.
- 10.3 walkthrough (text 4769, in progress): metadata edit year_begin -250→-251→-250 via autosave after the blank-strings fix; found nested sub-resource bug (Discovered).
- Step 0 (2026-11-20): `main.ts` logs unhandled rejections — a disallowed `?filter=` field used to kill the backend (crouton #28); verified 400 + API stays up.
- Spike: layout components CAN read their record — `useFormContext()` (vee-validate) gives the form values: page mode (text 4769), inline child (text 4769 under archive 256, route id = 256!) and `useEditModal` modal (annotation 83206; values include textSelectionId). → `lib/record-id.ts` `useRecordId()`; TextAnnotations / AnnotationContextList use it.
- 11.7 fixed in two layers:
  1. `shared/scope-subresource-schemas.interceptor.ts` (APP_INTERCEPTOR): rewrites `GET /<parent>/<child>/schemas` so the child's own sub-tables point at `/<child>/{id}/X` (crouton #29). Verified: /api/text/level, /archive/text, /ancientPerson/attestation, /level/attestation schemas now identical in scope to the top-level ones.
  2. Inline nesting itself is unsafe (shared relation_* URL params replay at every depth, crouton #31): text→Levels, level→Attestations + Generic structure, person→Attestations, archive→Texts are now `ChildList` components (`components/ChildList.vue`, configured in `custom-components.ts`, placed by layouts.mjs) that edit/create in modals (`useEditModal` / new `useCreateModal`, crouton #32) and delete via the parent sub-route. Verified on text 4769: level 4825 modal shows 1 text type / 7 attestations / 3 GTS (psql 1/7/3); attestation modal stacked on top shows 0 roles (psql 0); closing returns to the level modal; Add level 2 → level 54032 (max+1) → Delete (confirm) → gone (psql). Archive 256 lists 2 texts, Philokrates lists 2 attestations.
- 11.1/11.2 Papyrus view: `evwrit/evwrit.controller.ts` (plain Nest controller, prefix `evwrit/`): `GET evwrit/media/image/:imageId` proxies media.evwrit.ugent.be/image.php with `EVWRIT_MEDIA_SECRET` from .env (looked up by image id, only image/* passed through, Cache-Control private 1 day; secret never logged/sent — grep of apps/frontend clean), `GET evwrit/papyrus/:textId` (shared/papyrus.ts `loadPapyrus`), `GET evwrit/config` (public text URL, `EVWRIT_PUBLIC_URL`, default QAS). Needs `@Inject(ConfigService)` — tsx/esbuild emits no decorator metadata. `components/PapyrusImage.vue` (thumbnails, wheel/drag zoom-pan, fit/100%/open, frame follows aspect ratio, measurements table image vs text, Copy to text = PATCH 7 fields) — on the workbench next to the viewer (annotatedText findOne returns `papyrus`; layout 7/5) and at the top of the Text page Materiality collapse (`TextPapyrus.vue`, useRecordId). Verified: image 1440 = the p.cair.zen.3.59526 photo (label "PCZ 59526"), unknown id → 404; workbench 4769 shows both images, zoom 13%→21%, thumbnail switch; Copy to text on text 65190 (image 5562) → psql ML 0→2.05, MR 2.05→0, interlinear null→0.39 → reverted via API.
- 11.3–11.6 (endpoints in `evwrit.controller.ts` + `shared/text-context.ts`, one SQL each): `GET evwrit/text/:id/level-summary`, `GET evwrit/text/:id/people`, `GET evwrit/selection/:id/context`. ChildList gained `listUrl` / `enrichUrl` / `canAdd` / `canDelete` / `hint`.
  - 11.4 Text page Levels table shows text type › subtype, communicative goal, agentive role, production stage (text 65190: 6 levels, L1 "ADMINISTRATION › Letter › Official correspondence · conveying information / business matters; making a request / to arrange something · Official (to official) · copy").
  - 11.3 `TextPeople` (ChildList over /evwrit/text/:id/people): person (opens the person modal), TM id, roles, level; edit opens the attestation modal; adding goes via the level (hint). 65190: 3 rows = psql 3.
  - 11.5 `ExternalLinks` (TextLinks / PersonLinks / PlaceLinks, reads tmId + id from the form context): Trismegistos text/person/place, papyri.info/trismegistos/{tm}, EVWRIT public page from `GET evwrit/config` (`EVWRIT_PUBLIC_URL`, default https://qas.data.evwrit.ugent.be). Verified on text 65190 (TM 16338 → 3 links) and Philokrates.
  - 11.6 `AnnotationContextHeader` first item of every annotation form with a textSelectionId (annotationForm in layouts.mjs): syntax #22205 modal shows "bgu.1.321rpdupl · TM 9053 · Roman period (I-III AD) · 216 · Archive: Pakysis priest · L1 ADMINISTRATION › Petition › Petition · making a request · Citizen (writing to official)".
- 10.5 Delete guard: crouton-api never calls beforeWrite on delete (#30), so `shared/delete-guard.interceptor.ts` (APP_INTERCEPTOR) checks `DELETE /<route>/<id>` and `DELETE /<p>/<pid>/<child>/<cid>` against `shared/delete-guards.generated.ts` (codemod `--delete-guards`, part of `--all`: 160 referenced models / 221 FKs from schema.prisma incl. the hand relation Text.archive) and answers 409 "Cannot delete: still used by 1 level, 1 text keyword, 1 text location. Remove or re-link those first." Verified with ZZ rows via the API: archive with a text, text with level/keyword/place, person with attestation, level with attestation, location with a place link → all 409, rows kept; then deleting in dependency order (incl. child sub-routes) → all 200, psql counts 0, 17 texts. Regeneration drill still a no-op.
- 10.3 Walkthrough on text 4769 (p.cair.zen.3.59526), research order, psql per step, all reverted:
  1. metadata: year_begin -250→-251→-250 (autosave); links TM/papyri.info/EVWRIT; people: 7 rows = psql 7.
  2. levels: level 4825 modal 1 text type / 7 attestations / 3 GTS (psql 1/7/3); added communicative goal "thanking someone" inside the modal → psql row 6314 → deleted → 0; level summary columns; deleting level 4825 → "Cannot delete: still used by 7 attestations, 3 generic text structures, 1 text type." shown in the list, level intact.
  3. materiality: papyrus images on the Text page + workbench, zoom, thumbnails; copy to text (on 65190, see 11.2).
  4. structure: GTS #21170 part number 1→2 via the workbench card modal (psql 2) → 1.
  5. hands: hand #1626 number 1→2→1 (API); scribe from text 60 → 400 "The scribe must be attested in the same text …", attestation unchanged.
  6. annotations: syntax #83206 revision status → "done" via card modal (badge + psql) → null; context header in the modal.
  Widths (CDP emulation): 1440 px → content column 1158, table 1109, form 1077, modal 1224 (85%); 1920 px → column 1638, table 1589, form 1557, modal 1632 (85%) — after lifting crouton's 1280px page wrapper (before: table 1246 / form 1214 at 1920; CROUTON-ISSUES #33).
- Done-means status (2026-11-20): sidebar concept groups ✓ (0.11); FK wiring 0 unwired ✓ (1.3); layouts for all concepts ✓; Text related lists ✓ (5.x, 11.3/11.4); annotation-in-context list + edit refresh ✓ (7c); anchor locator + tests + report ✓ (7a); creation with max+1 ✓ (0.8, 2.2, 5.8, 11.7 level); validate/typecheck/lint ✓ + regeneration drill ✓ (10.0–10.2); project.md ✓; screen real estate ✓ (above); related concepts ✓ — open in modals (user decision 2026-11-20, crouton can't deep-link #15).
- QAS dump restored (2026-11-23): `evwrit` in evwrit-pg is now the full QAS `public` schema (323,533 texts, 1.94 M text_selection, 1.0 GB); the 17-text test DB is kept as `evwrit_test` (rollback: swap names back). The 2026-11-20 dump broke off (SSL EOF) after 177 tables → 19 tables (`text_structure_*` lookups, text_translation, typography_annotation, url, writing_direction) re-dumped data-only on 2026-11-23 and restored in between data and post-data; all 218 FKs + 360 PK/UQ created, so consistent. Re-added `annotation_override_annotation_id_idx` (initdb/021), sync-sequences (170), ANALYZE. Smoke: 197 resources, 0 failures, 7 s. QAS server DB is 5.2 GB only because it holds 4 `prev_*` backup schemas (≈1 GB each) next to `public`. No FK indexes on QAS: text_selection by text_id = 26 ms seq scan, typical workbench 63 ms; outlier p.sorb.2.69 (6,957 selections) → annotatedText 21.7 MB / 7.3 s (payload, not DB).


## Researcher UX implementation handoff — 2026-11-23

Status: implementation work rounded off at the user's request; remaining verification and known issues below are intentionally open. This section supersedes older notes above about autosave, editable View pages, immediate measurement copying, and annotation lists embedded in the Text page. Branch: `ux/researcher-workflows`. Changes are local and uncommitted; nothing published or deployed.

### Scope and decisions

- User asked to start and use the UI, consult `background-info` for FileMaker concepts/UI, implement the approved researcher workflow plan, and apply Modern Web Guidance (https://developer.chrome.com/docs/modern-web-guidance?hl=nl).
- User explicitly requested maximum reuse of Crouton save/lookup functionality and autonomous execution without questions. Crouton remains responsible for forms, lookups, validation, uniqueness checks, transport, and normal buttons. No dependency patches or DB schema changes.
- Consulted the Crouton/project, BrowserOS neo, and Modern Web Guidance skills; guidance reviewed for forms, accessibility, and validation after interaction. Browser walkthroughs used BrowserOS neo.
- Preserve scholarly records, annotation offsets and the locked edition. Current session made no saved changes to research records. An unsaved comment on text 34 was discarded through the UI. Disposable-record save verification has not been performed.
- Development services remain running: UI http://localhost:4200, backend http://localhost:3000, PostgreSQL localhost:5433 (`evwrit-crouton-dev-1`, `evwrit-pg`). Full corpus is in `evwrit`; prior small dataset remains `evwrit_test`.

### Implemented

- [x] Set `crouton.json` `autoSave:false` for explicit record saves.
- [x] Native readonly View uses Crouton modal presentation to avoid its page View/edit bug. Readonly child lists and materiality hide mutation controls.
- [x] Workbench title search uses `ctx.q` and combines it with existing title filters; list and count share filtering. Added `annotatedText/search.ts` and `search.spec.ts`.
- [x] Native sidebar admin sections initially collapse and remember expansion; skip link, search labels, native field legend associations, responsive shell, and narrow-screen native sidebar collapse added in `App.vue`/`style.css`.
- [x] Text/workbench headings retain title, IDs and revision context, provide section jumps (replaced by tabs 2026-11-27) and links between text and workbench. Readonly modal closes before workbench navigation. Keyed router view fixes cross-resource component reuse.
- [x] Readable selectable edition with lock explanation; replace large embedded annotation list on Text with workbench navigation.
- [x] Annotation cards show context, paginate at 20 and provide keyboard jump navigation. Filters distinguish all revisions from no revision; no matches offers reset. Editors show text identity, passage, lines and anchor status.
- [x] Shared annotation refresh updates cards, viewer and count; selection scoped by text; reduced-motion scrolling and labelled controls.
- [x] Measurement copying opens native Crouton fields for explicit review/save. Parent form baseline updates after saved measurements; dirty parent prevents conflicting separate editor. Image controls support keyboard pan/zoom and accessible names.
- [x] `RecordSafety.vue` and `workflow-safety.ts` add dirty status, navigation/cancel/unload guards, field-error review and pending/error state around native forms.
- [x] `ReliableFormModal.vue` retains Crouton's FormModal and resourceApi, waiting for successful save before dismissal. Native JsonFormModalService closes without awaiting async save; this thin wrapper addresses that limitation. Failed saves retain form values; pending forms become inert. Filtered measurement forms retain RecordSafety.
- [x] Maintained layouts and readonly component registrations live in `tools/layouts.mjs` and `custom-components.ts`; generated resource JSON updated. No database pull or migrations performed.

### Verification completed

- Backend anchor/search tests: 14 passed (includes 3 search cases).
- Backend typecheck and workspace lint passed; frontend/backend builds passed, including after regeneration. Existing build warnings about chunk size/Zod annotations remain.
- Crouton validation: 197 resource files, 0 issues. Read-only resource smoke: 197 resources, 0 failures.
- Search verified: `bgu.1.199r` returns text 34 and count 1; combined filter and no-results cases work.
- Browser: native readonly View, edit form, unsaved Cancel dismissal retaining draft, accepted Cancel discarding draft, text section navigation, text/workbench return navigation, annotation edit context (#708409), and seven-field measurement review checked without saving research data.
- Browser: workbench aggregate Save/Cancel hidden; readonly View → workbench dismisses dialog and preserves return context. At 390px sidebar auto-collapse makes header/form readable; workbench horizontal overflow remains open below.
- Regeneration run: `pnpm exec crouton update resources --skip-pull --yes`, then `node tools/crouton-codemod.mjs --all`. It applied latest text/workbench layouts and restored sidebar labels from generator constants. `autoSave:false` survived. Post-run lint/build and validation passed. This was NOT a final no-change regeneration proof.

### Remaining work / known issues (not completed)

- [x] (2026-11-23) Add a capturing native dialog `cancel` event guard as well as keydown guards. Escape while dialog is inert may bypass wrapper keydown; native modal closes before emitting cancellation. Prevent close while pending and retain dirty-draft confirmation.
- [x] (2026-11-23) In ReliableFormModal failed-save recovery, clear pending/inert before `nextTick` and focusing the alert; current catch attempts focus while dialog is still inert.
- [x] (2026-11-23) Run browser save/failure/retry/duplicate-submit checks on disposable records through app forms, then delete those fixtures. Verify measurement save and annotation refresh end-to-end; current session only reviewed/canceled these dialogs.
- [x] (2026-11-23) Fix horizontal workbench overflow at 390px caused by annotation text, then repeat narrow layout and keyboard checks. Desktop sticky-header overflow-wrapper fix is applied, but its final visual retest is also outstanding.
- [x] (documented, not fixable here — CROUTON-ISSUES #15, project.md) Cold native deep links such as `/crouton/text?id=34&event=update` still show the table (existing Crouton limitation). Keying the router view fixes cross-resource navigation only; do not claim cold deep-link support.
- [x] (2026-11-23, no change needed) Decide whether to keep generated sidebar labels or update `SIDEBAR_GROUPS` in `tools/crouton-codemod.mjs`; it currently restores older labels during regeneration. Do not fix only generated `crouton.json`.
- [x] (2026-11-23) Repeat regeneration with before/after hashes once sources are settled and confirm no unintended changes. Validate and run relevant checks after remaining fixes.
- [x] (2026-11-23) Remove trailing blank line at EOF in `apps/frontend/src/lib/annotation-layers.ts`; latest `git diff --check` reported it.
- [x] (2026-11-23) Update `.claude/skills/crouton/project.md` / `CROUTON-ISSUES.md` with native modal async-close behavior and the final adopted workarounds when closing these follow-ups.

### Files and continuation

- Backend: `apps/backend/src/app/resources/annotatedText/{repository.ts,search.ts,search.spec.ts}` and 23 maintained resource layouts.
- New frontend components: `EditionHelp.vue`, `WorkspaceHeader.vue`, `WorkspaceSection.vue` (removed 2026-11-27, tabs), `RecordSafety.vue`, `ReliableFormModal.vue`.
- Existing frontend changes: App/style/main/custom-components, annotation viewer/context/list and refresh utilities, ChildList, TextPapyrus/PapyrusImage, TextAnnotations, edit-modal helper; new `lib/workflow-safety.ts`.
- Generation sources: `tools/layouts.mjs`; global setting: `crouton.json`. No edits to installed Crouton packages.
- This section is the authoritative current-session record; `TASKS-researcher-ux.md` points here. Preserve prior TASKS history as historical evidence, not the current behavior specification.

### Follow-up closure — 2026-11-23 (second session)

- Escape guard: `ReliableFormModal.vue` now also listens to the native `<dialog>` `cancel` event in the capture phase (blocked while pending; dirty → confirm once per Escape, shared with the keydown guard). Failed save clears pending/inert before `nextTick` + alert focus.
- 390px: workbench overflow was the annotation pager (`Next annotations` button, nav now `flex-wrap`) and the papyrus image source/copyright line (`[overflow-wrap:anywhere]`). After the fix: document 390/390, form 292/292; 1440px 1327/1327; workspace header stays sticky (top 0 after scrolling 2000px). Measurement table scrolls inside its own `overflow-x-auto` (intended). Found: annotated-text does not re-layout on viewport resize (CROUTON-ISSUES #35).
- Sidebar labels: `crouton.json` `sidebarGroups` equals `SIDEBAR_GROUPS` in the codemod (App.vue collapse relies on the "Admin" prefix) → nothing to change; the codemod stays the source.
- Browser save checks (BrowserOS neo, text 2 "P.Heid.Arab. I 02", Levels child list, fetch/XHR hook in the page to fail or delay the request):
  1. dirty Escape → "Discard unsaved changes to this record?", dismiss keeps the dialog;
  2. simulated 500 → alert "Could not save. Your changes are still here…", focused, values kept, dialog not inert;
  3. retry with a 3 s delay: inert + "Saving changes…", second Save click → still 1 request, Escape while pending → stays open, closes after save; psql exactly 1 new level (#323688);
  4. edit via Edit Levels → PATCH saved (psql);
  5. Delete → confirm "Delete this level (#323688)?" → row gone; level counts back to baseline (text 2: 1, total 323631).
  6. annotation refresh: syntax #1794324 on text 60 revision → done via card modal, card shows "done" without reload, psql done → reverted to NULL (API).
  7. measurements: text 65190 "Review measurements" → Save, parent form shows ML 2.05 / MR 0 / interlinear 0.39, not dirty; psql confirmed → reverted (ML 0, MR 2.05, interlinear NULL).
- Regeneration proof: shasum of 667 tracked+new files under apps/, crouton.json, prisma/, tools/ before and after `crouton update resources --skip-pull --yes` + `node tools/crouton-codemod.mjs --all` → identical.
- Checks: backend tests 14/14, typecheck, lint, build exit 0, `crouton validate` 197/0, smoke 197/0, `git diff --check` clean.

- Empty tables fixed (2026-11-23): `/crouton/attestation` (and 23 others: both structure-annotation lists and all 21 link tables) showed rows with only View/Edit buttons. crouton-core builds the table data schema from non-relation columns only, so an all-relation table falls back to `emptyTableView` (CROUTON-ISSUES #36). `crouton-codemod.mjs --layouts` now puts the primary key first in such tables (`ensureScalarTableColumn`, idempotent: 2nd run 0 changes). Result: 0 of 197 resources with an empty table; Attestations shows ID · Person · Level · Hypertype · Education · Graph type, search by person works; sub-tables gain an ID column. validate 0 issues, smoke 0 failures, lint OK.
- Docker image (2026-11-23): one image `evwrit-crouton` (root `Dockerfile`, `docker/Caddyfile`, `docker/entrypoint.sh`): Caddy :8080 serves the Vue build and proxies `/api/*` → NestJS :3000 (run with tsx from source, because crouton-api imports hooks.ts/repository.ts at runtime). Build generates client/types with `crouton update resources --skip-pull` (no DB). Optional basic auth (`BASIC_AUTH_USER`/`BASIC_AUTH_HASH`, /health exempt); the app itself has no login — access must be restricted at the proxy. `compose.prod.yml` + `.env.prod.example`, docs in DEPLOY.md. Verified locally: image 1.07 GB, healthy, smoke 197/0 through Caddy, Attestations + workbench + papyrus image in the browser, basic auth 401/200 with /health public, compose with `$$`-escaped hash. Stale scaffold frontend Dockerfile/Caddyfile removed. Not pushed to a registry.
- Slim production image + GHCR (2026-11-24): `Dockerfile` stages `build` → `runtime` (BantuLex layout, node:24.21.0-trixie-slim + tini + caddy). Backend now compiled per file by tsup (every src .ts → own .js, relative imports kept as requires, zod types once in generated-types.js, resource.json copied; data-source index.js exports the client because crouton `import()`s it) and run with `node dist/apps/backend/main.js` (no tsx). Runtime deps via `pnpm deploy --prod`, minus the Prisma CLI peer toolchain and other-DB query compilers. 1.07 GB → 453 MB (node_modules 145 MB). Verified: healthy, smoke 197/0, API responses identical to dev (annotatedText differs only in tie order), labels/delete-guard 409/next-id create+delete, papyrus + media proxy, browser (attestation, workbench, text edit), basic auth, SIGTERM stop. `.github/workflows/image.yml` calls `GhentCDH/.github/.github/workflows/ghcr-publish.yaml@v1` (target runtime, linux/amd64; v* tag → semver+latest, main → :main, PR → build only). DEPLOY.md + compose.prod.yml updated to ghcr.io/ghentcdh/evwrit-crouton.
- QAS deployment (2026-11-24): https://qas.evwrit-admin.ghentcdh.be on gcdhdockqas1. Image ghcr.io/ghentcdh/evwrit-crouton:0.1.0 (tag v0.1.0), `/etc/docker/compose/evwrit_admin_qas` + systemd `evwrit_admin_qas.service`, `127.0.0.1:8195` (free port, localhost only), Caddy site behind basic auth realm `evwrit` (caddy-config PR #26), DNS CNAME via Hetzner. Database: shared QAS `evwrit_qas` on gcdhpsqlqas1; its sequences were synced (168/180 behind → 0). `sync-sequences.sql` now only touches the public schema (QAS also holds prev_* backup schemas).
- Crouton 0.2 migration (2026-11-27, branch `crouton-0.2`): all `@ghentcdh/crouton-*` + create-crouton pinned to 0.2.0-rc.6, following upstream `migrate-to-0.2.0.md`. Step 6: the generated Prisma client is no longer a workspace package (`'!generated/*/client'` in pnpm-workspace.yaml, `@prisma/client-runtime-utils` added, `generated/default/types/package.json` committed, `.gitignore`/`.dockerignore` patterns), so CI and the Dockerfile use `pnpm install --frozen-lockfile` + `crouton generate --yes` without stubs, and the runtime image copies the client into node_modules. Step 7: `zodOutput` → `output`. `crouton migrate` moved annotatedText `tag` → `openapi.tag` and synced the agent files. Removed the eq→in filter rewrite (CROUTON-ISSUES #1). Kept the delete guard (#30; `beforeWrite` now also runs on delete, and every local hook handles `data` undefined). Steps 0, 8, 9, 12, 13 were n/a. Verified: validate 197/0, lint/typecheck/build, unit tests 11+3, smoke 197/0 and `?q=abc` 200 on every list (dev and image), nested `/text/:id/level` + `/level/:id/attestation` with labels and `?q=`, Int `:equals` 200 / bad value 400, delete 409 guard + create/delete (top-level and `text/:id/textKeyword`), attestation edit form shows labels and saves unchanged, regeneration drill → empty diff, image 478 MB healthy. Deep links (#15) still don't open the record.
- Tabbed concept forms (2026-11-27, crouton 0.2 `tabs`, user request): Text → Text and metadata (identification, date, content, admin collapse) · Materiality (papyrus, measurements & layout, material lists) · Levels and people · Places and classification · Translations and references; Level → Text type & ancient label · Communication · People · Generic structure (ID/text/number row above); Attestation → Social profile (+ remarks) · Roles & occupations ("Who & where" above); Ancient person → Person · Attestations. Same tabs in the read-only view modals. Annotation modals unchanged. Section markers (`WorkspaceSection.vue`, `Text…Section`) and the header's jump nav removed. No `syncQuery`: it made the dirty-record router guard fire `confirm()` on every tab switch, leaked `?tab=` into the next record, and a nested level modal opened on the text page's tab number. RecordSafety "Review errors" now opens the tab with the error and focuses the field via `data-control-id`. Verified in the browser at 1440/390 px: tab labels, contents and sub-tables in every tab, error badge + Save disabled, save from the Materiality tab persisted (lines_min 7, then reverted to null via the app), level modal over the text page with its own tabs, view modal tabs, Attestation and Ancient person tabs; validate 197/0, lint/typecheck/build, regeneration drill empty, smoke 197/0.
- View relation names (2026-11-27, user request: text 471's Archive "Soldiers of the numeri of Arsinoe" invisible on QAS): every read-only relation chip was empty in crouton 0.2 (CROUTON-ISSUES #37). New `RelationLabels.vue` + codemod `viewRelations` on 50 resources (21 hand-made views, the rest generated flat views); 13 nested includes on text, 6 on level, 4 on attestation, 1 on location (owning side only; text/471 +476 B, back sides unchanged). Verified in the browser: text 471 view (Archive/Era names, Format/Revision/Drawing `— · Not set`, places Krokodilopolis/Arsinoites, projects, languages, scripts, links; 0 empty chips), chip opens the archive view, attestation (person/level/roles/occupations…), level, location ("303 records"), textLocation link view ("Karanis (TM 1008)"); edit forms unchanged (sub-tables). validate 197/0, lint/typecheck/build, codemod idempotent, regeneration drill empty, smoke 197/0.
- Crouton 0.2.0 final (2026-12-02, branch `crouton-0.2`): all `@ghentcdh/*` 0.2.0-rc.6 → 0.2.0; `crouton migrate` (197 current, 1 agent file synced). Step 15 security defaults: 15a n/a (no auth provider, Caddy basic auth only); 15b filters allowlisted — autocomplete lookups and hook filters pass, undeclared filters now 400 (see CROUTON-ISSUES status); 15c n/a (max pageSize 200); 15f ported from the 0.2.0 scaffold: `helmet` (CSP off, CORP cross-origin), CORS only with `CORS_ORIGINS`, `TRUST_PROXY`, `@nestjs/throttler` (`RATE_LIMIT_PER_MINUTE`, default 600; dev compose 100000). The image sets `TRUST_PROXY=2` and the in-image Caddy trusts private-range proxies, so the limit is per client IP behind the host's Caddy (verified: separate buckets per X-Forwarded-For). Dropping `--skip-pull` is not possible: `db pull` would remove the hand-added FK-less relations (0.7). Verified: validate 197/0, lint/typecheck/build, unit tests 14/14, regeneration drill no-op, smoke 197/0 (dev and image), `?q=` 200, nested `/level/:id/attestation`, create+delete keyword 200/200, delete guard 409, UI on dev (Text view tabs, workbench with annotations + papyrus image, attestation edit form labels, column header sort + Filters panel). Image 478 MB healthy.
