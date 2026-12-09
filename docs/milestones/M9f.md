# M9f – Fixes from use: delete a project, downstream highlighting

Status: **done 2026-12-09**, approved 2026-12-09 (an owner can delete a project with other members, who are warned about; the mode pill toggles too). Milestone branch: `claude/amazing-cannon-fru3y9` (this session's branch; task branches `m9f/t<k>-<slug>` merge into it).

From PLAN.md: Two small gaps found while using the app. No new concepts; both extend what exists.

- **Delete a project.** There is no way to delete a project today, although RLS already lets an owner delete one (`owners delete projects`) and every table cascades from `projects`. Add `deleteProject` to the `Repository` interface (in-memory and Supabase). The cascade does not reach Storage, so the files under the project's prefix in `project-files` (plan images, photos) are removed too, before the row; if that fails, nothing is deleted and the person is told. In the UI: "Ta bort projekt" in the project's menu on the project list and project page, owners only, with a confirmation that names the project and says what goes (floors, devices, photos) and that it cannot be undone. A member who is not the owner gets "Lämna projekt" instead (removes their own `project_members` row; needs an RLS policy for that). pgTAP: an editor cannot delete the project, the owner can, and a member can leave but not remove others.
- **Highlight downstream, unless a leaf is selected.** A device that feeds something shows everything downstream of it on the first tap; tapping it again toggles to downstream plus its upstream parents (without its siblings); another tap toggles back. A leaf keeps the lateral view (upstream path plus the rest of its circuit) and does not toggle. Switch → light control links show in every state. The rule lives in the plugin's `linked`, which gets the mode as input; the mode is UI state in `linked-store.ts`, reset when the focus changes, never saved or undone. A repeated tap in 2D, 3D, the panel view, the tree and the lists toggles it.

**Done when:** an owner can delete a project on a phone and it is gone with its files (and a non-owner cannot); tapping a junction box in the middle of a circuit highlights only what it feeds, tapping it again adds its upstream parents without its siblings, in 2D and 3D, while tapping an outlet at the end shows its upstream path and the rest of its circuit and does not toggle.

## Planning notes (agents skip)

Where we start:

- `Repository` (`packages/core/src/repository/repository.ts`) has `listProjects`, `loadProject`, `createProject`, saves, `createFloor`, `deleteFloor`. `InMemoryRepository` is `core/repository/memory.ts`; `SupabaseRepository` also has attachments and `shareProject`. `ProjectSummary` is `{ id, name, kind }`: the client does not know its own role in a project.
- RLS (`20261119120000_projects.sql`): `owners delete projects` (`project_role(id) = 'owner'`); `owners remove members` (owner, not themselves). No policy lets a member remove their own row. Every project table cascades from `projects`, `attachments` included.
- Storage (`project-files`): attachments at `<projectId>/<attachmentId>.<ext>` and small JSON files at `<projectId>/<name>.json` (`project-json.ts`: AI readings, PDF page sizes). All flat under the project's folder, so one `list(projectId)` finds them; the attachments table alone would miss the JSON files. `writers delete project files` lets owners and editors delete them.
- UI: the project list is plain cards (no menu); floors use `RowMenu` with an inline `alertdialog` confirmation (`floor-manager.tsx`). The project page has a `PageHeader`.
- Linked: `powerLinked(ctx, focus)` walks upstream to the first breaker (or the top), then lights everything that breaker feeds; a breaker or panel lights everything below it plus its path. `LinkedSet` is `{ focus, path, circuit, control }`; every view maps those roles to tones (`link.path`, `link.circuit`, `link.control`). `linkedStore` holds `{ focus }`, set from the editor's selection and the open container child. Taps arrive through the select tool's `onTap` (`canvas/base-extension.ts`), `selectPicked` (`view3d/select.ts`) and `focusDevice` (panel view, tree, circuit list, search).

Options considered:

- Delete through an RPC that removes the row, with a trigger or edge function removing files (rejected: Storage objects cannot be removed reliably from SQL, and an edge function with the service role breaks ADR 0004). The client removes the files as the user, then the row, after checking it is the owner.
- Typing the project name to confirm (GitHub-style) (rejected for a prototype: the confirmation names the project and the button is destructive-styled; the person can ask for it).
- A new `downstream` role in `LinkedSet` (rejected: every view would need a fourth tone; downstream devices fill `circuit`, the parents fill `path`, so the tones already say "fed by this" and "feeds this").
- Detecting the repeated tap by watching the selection store for a re-select of the same device (rejected: other code re-sets the selection, such as a floor reload, and would flip the mode by accident). Each tap site calls one helper.

Questions for the person at approval:

1. Deleting a project that has other members deletes it for everyone. The confirmation says so ("N personer till har tillgång och förlorar den"). OK, or should an owner have to remove the others first?
2. The highlight's mode shows as a pill over the canvas beside the floor pills ("Matar" / "Matar + matas från"), and tapping the pill toggles too, so it works without re-tapping a small marker. OK?

## Design decisions for this milestone (approve with the plan)

1. **Roles in the client.** `ProjectSummary` gets `role: MemberRole` (the caller's own `project_members` row) and `memberCount: number` (for the delete warning). The project page reads it from the same projects-list query (`useProjects`), so there is one source. The in-memory repository records the creator as owner.
2. **`deleteProject(projectId)`** on `Repository`:
   - Supabase: (a) read the caller's role; not the owner → `NotFoundError`, nothing touched; (b) `list` the project's folder in `project-files` (paged until empty) and `remove` every object; any error → `RepositoryError`, the row is not deleted; (c) delete the `projects` row; the cascade does the rest. If (c) fails after (b), the project stays and its files are gone; the error says so (`RepositoryError` with code `files-removed`), and a retry finishes the job.
   - In-memory: removes the project and its floors; non-owner → `NotFoundError`.
3. **`leaveProject(projectId)`** on `Repository`: deletes the caller's own membership row. A new migration adds the policy `members leave projects` on `project_members` for delete: `user_id = auth.uid() and role <> 'owner'`. An owner cannot leave (the UI never offers it). No change to generated types.
4. **UI.** The project list cards get a `RowMenu` (⋮) beside the link; the project page header gets the same menu. Items: owners "Ta bort projekt" (destructive); others "Lämna projekt" (destructive). Both open a confirmation as a sheet dialog (`ui/sheet-dialog.tsx`) over the page: deleting names the project, lists what goes (floors, devices, photos and plan images), says it cannot be undone and, when there are other members, that they lose access; leaving says the person needs a new invite to come back. After success: navigate to `/` (from the project page) and invalidate the projects query. On failure the sheet stays open with the error (`files-removed` has its own text). Owners also lose the project's offline/cached state: the model store is cleared if the deleted project is open.
5. **Linked mode.** Core: `type LinkedMode = 'downstream' | 'both'`; `DomainPlugin.linked(ctx, deviceId, mode)`; `LinkedSet` gets `toggles: boolean`, true when the mode changes the set (the focus feeds something and has something upstream). Furnishing and any plugin without the rule ignore `mode` and return `toggles: false`.
6. **Power's rule** (`powerLinked`):
   - **Feeds something** (any traced downstream device, a panel, a breaker with loads): `circuit` = everything downstream of the focus through sub-panels, by depth; `path` = empty in `downstream`, the upstream path to the root in `both`. Siblings are never included.
   - **Leaf** (nothing downstream): as today, `path` = upstream, `circuit` = the rest of its circuit from its breaker; `toggles: false`.
   - A main panel feeds but has no upstream: `toggles: false`.
   - `control` as today in every state. The "no id in two lists" invariant holds.
7. **Mode state.** `linkedStore` becomes `{ focus, mode }`; `mode` resets to `'downstream'` whenever the focus changes (including a cleared focus) and is never saved or undone. One helper, `tapLinked(deviceId): boolean` in `linked-store.ts`: when the device is already the focus and the current set `toggles`, it flips the mode and returns true. The select tool's plain tap, `selectPicked` and `focusDevice` call it first; when it returns true they leave the selection as it is. `currentLinked`'s cache keys on the mode too.
8. **Mode pill.** When the set `toggles`, a pill over the canvas (2D and 3D, in the same floating row as the floor pills, so the viewport never moves) says "Matar" or "Matar + matas från" (`linked.mode.downstream` / `linked.mode.both`); tapping it toggles the mode. Hidden while connecting, like the floor pills. A leaf shows no pill.

## Shared building blocks

| Building block                                                       | Location                         | Exists? | Used by |
| -------------------------------------------------------------------- | -------------------------------- | ------- | ------- |
| `RowMenu` (⋮ menu)                                                   | `features/projects/row-menu.tsx` | yes     | T1      |
| Sheet dialog for confirmations                                       | `ui/sheet-dialog.tsx`            | yes     | T1      |
| i18n sections `projects.delete*`, `projects.leave*`, `linked.mode.*` | `apps/web/src/i18n/sv.json`      | no (T0) | T1, T2  |
| `expectStableViewport`                                               | `apps/web/e2e/layout.ts`         | yes     | T2      |

## Tasks

Common acceptance for every task:

- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has unit tests.
- UI text is Swedish via i18n keys.
- UI works with touch on a 390×844 viewport, with an e2e test.
- The implementer's pre-finish checklist (`.claude/agents/implementer.md`) is done.

### T0 – Setup (orchestrator)

- The i18n keys above (Swedish text final; tasks may add keys inside their sections).

### T1 – Delete and leave a project

- **Depends on:** T0
- **Touches:** `packages/core/src/repository/*` and its tests, `packages/data-supabase/src/repository.ts` and its integration tests, a new migration in `supabase/migrations/`, `supabase/tests/database/`, `apps/web/src/features/projects/*`, `apps/web/src/i18n/sv.json` (its sections), `apps/web/e2e/` (a new spec)
- **Model:** opus (RLS, repository interface)
- **Review:** yes
- **Read:** decisions 1–4; ADR 0004; AGENTS.md § Database and secrets
- **Goal:** owners can delete a project with its files; other members can leave it.
- **Acceptance:**
  - pgTAP: an editor and a viewer cannot delete the project; the owner can, and its floors, members and attachments go with it; a member can delete their own membership but not another's; the owner cannot leave.
  - Integration (local stack): `deleteProject` as owner removes the row and every object under the project's folder (an attachment and a JSON file); as an editor it throws `NotFoundError` and nothing is removed; `leaveProject` as an editor removes only their row.
  - Unit tests for the in-memory repository.
  - E2E on 390×844: an owner deletes a project from the list's menu and from the project page; it is gone from the list. A shared member sees "Lämna projekt", not "Ta bort projekt".
- **Out of scope:** transferring ownership; removing other members from the UI.

### T2 – Downstream highlighting with a toggle

- **Depends on:** T0
- **Touches:** `packages/core/src/plugin/{types,linked}.ts` and tests, `packages/plugin-power/src/linked.ts` and `test/linked.test.ts`, `packages/plugin-furnishing` (only if it implements `linked`), `apps/web/src/features/linked/*`, `apps/web/src/features/floorplan/canvas/base-extension.ts` (the select tool's tap only), `apps/web/src/features/view3d/select.ts`, the 3D pill placement if it is not shared, `apps/web/src/i18n/sv.json` (`linked.mode`), `apps/web/e2e/linked-*.spec.ts`
- **Model:** opus (core plugin interface, `canvas/`, the store)
- **Review:** yes
- **Read:** decisions 5–8; ADR 0003; `features/linked/README.md`
- **Goal:** a device that feeds something shows what it feeds, and a second tap adds its parents; a leaf keeps the lateral view.
- **Acceptance:**
  - Unit tests (power): a chain panel → breaker → junction box → outlet A → outlet B with a sibling outlet C on the same breaker: the junction box shows A and B only, then A, B plus breaker and panel in `both`, never C; a sub-panel shows everything below it through its breakers; a leaf (B) shows path plus A, C and the box, with `toggles: false`; a main panel has `toggles: false`; switch → light control in both modes; no id in two lists.
  - Unit tests (web): `tapLinked` flips only for the current focus with `toggles`; the mode resets when the focus changes.
  - The large synthetic project's highlight stays within the PLAN.md budget (existing perf test extended to both modes).
  - E2E on 390×844: tap a junction box, then tap it again, in 2D and in 3D, and the highlighted set changes as above; the pill toggles too; tapping an end outlet twice changes nothing and shows no pill; the canvas does not move (`expectStableViewport`).
- **Out of scope:** new tones or legend; changing what the circuit list shows.

### T3 – End-to-end and results (orchestrator)

- Run every suite (incl. Supabase), check the "Done when" on a phone viewport, update READMEs (`features/linked/README.md`), write results and follow-ups here, mark done in PLAN.md, open the PR.

## Order and parallelism

One agent at a time (ADR 0005): T0 → T1 → T2 → T3. T1 and T2 have disjoint Touches apart from their own i18n sections, so the order between them does not matter.

## Results

- **T1 – Delete and leave a project** (reviewed, approved). `Repository.deleteProject` and `leaveProject` (in-memory and Supabase); `ProjectSummary` has `role` and `memberCount`; `MemberRole` is a Zod enum in core (data-supabase's sharing role is now `ShareRole`). Supabase delete: owner check, then every object under `<projectId>/` in `project-files` (recursive, paged), then the row; a short removal stops before the row, and a failed row delete after the files reports `files-removed` (own text; a retry finishes). New migration `20261209120000_leave_project.sql` (policy "members leave projects"). `ProjectMenu` with a confirmation sheet on the project list cards and the project page header; the delete warning counts the other members. pgTAP `delete-project.test.sql` (16), 5 integration tests, unit tests, e2e `delete-project.spec.ts`. Also touched: `synthetic-save.ts`, `e2e/mock-supabase.ts` (embedded selects), ADR 0004 (one paragraph), `rls.test.sql` (its "editor cannot remove members" check now targets another member's row).
- **T2 – Downstream highlighting** (reviewed; one fix). `LinkedMode` and `LinkedSet.toggles` in core; `powerLinked(ctx, id, mode)`: a device that feeds something shows what it feeds, plus its upstream path in `both`; a leaf keeps path and the rest of its circuit; `toggles` only when it feeds something and has something upstream (so not a main panel). `linkedStore` holds `{ focus, mode }`, mode reset on a focus change. `tapLinked` (in `use-linked.ts`, to avoid an import cycle) is called by the select tool's plain tap, `selectPicked` and `focusDevice`; it flips only when the pick would otherwise change nothing (review fix: a focus kept across a floor switch, or a breaker with its panel closed, navigates instead). `ModePill` in 2D and 3D toggles too; the floor pill's look became the shared `FloatPill`. Unit tests (chain with a sibling, sub-panel, leaf, main panel, switch, invariant), perf for both modes, e2e `linked-mode.spec.ts` in 2D and 3D under `expectStableViewport`.
- Suites on the merged branch: typecheck and lint pass; `pnpm test` 1525/1527 on the full run, with the two perf timings (search index, 3D main-panel highlight) failing under the parallel load and passing twice when run alone; `pnpm test:db` 82/82; repository integration 13/13 (the suggestions file needs the `ai-pass` function, which cannot be served here, as in M9e); e2e 123/126 on the local stack; the 3 that fail are the `ai-import` and photo-analysis specs that need the `ai-pass` function served (the same 3 as in M9e).

## Follow-ups

- The `files-removed` path has no integration test (the local stack cannot make the row delete fail as a signed-in user).
- A file uploaded by an editor while an owner deletes the project can be left in Storage.
- The search-index and 3D-highlight perf tests are close to their budgets when every Vitest project runs at once in this container.
- The synthetic projects have no junction boxes or chained loads; the e2e rewires one circuit. A chain in `generateProject('medium')` would make the downstream view easier to try by hand.
