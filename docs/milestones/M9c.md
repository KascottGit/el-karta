# M9c – Wall editing fixes: face handles, detaching ends, thickness gizmo

Status: **implemented**; results below. Milestone branch: `claude/amazing-cannon-fru3y9` (this session's branch; task branches `m9c/t<k>-<slug>` merge into it).

From PLAN.md: three changes to wall editing, in 2D and 3D, all built on the M9b handle and gizmo code (no second copy of drag, snapping or preview logic):

- **Move handles on the wall faces.** One handle just outside each face (centre line ± thickness/2 plus a fixed screen-pixel gap), at the wall's midpoint, so it stays visible and grabbable at any zoom. 3D: check that the face gizmos stay outside the wall at close zoom too.
- **Detach a wall end from a joint.** A "Lossa" action on a selected corner (on desktop also a modifier while dragging); the freed end drags alone and snaps like any other point, so dropping it on another end joins it there. No data-model change. Undo restores the joint in one step.
- **Thickness gizmo.** A grip on each face, visibly different from the move arrow. Dragging a face moves that face only: the opposite face stays put and the centre line shifts by half the change. A modifier (desktop) or a panel toggle (phone) changes thickness symmetrically. The face snaps to other walls' faces and ends with the M9b screen-relative reach. Shows the thickness in cm while dragging, previews live (joined corners re-mitre), commits as one edit. The same grips in 3D. The text field stays.

**Done when:** at full zoom on a 30 cm wall both move handles are visible and work; one wall's end can be pulled out of a three-wall corner while the other two stay joined, and undone in one step; a wall's thickness can be matched to a plan by dragging one face onto the drawn line, on a laptop and a phone, in 2D and 3D, without touching the text field.

## Design decisions for this milestone (approve with the plan)

1. **One handle stack per face, along the wall's normal at its midpoint.** For a single selected wall (`wallsMovable`, as today), each face gets, from the face outwards: the thickness grip (a short bar lying along the face, `GRIP_PX` = 6 px deep and about 20 px long, white with the selection outline), a gap of 4 px, then the move double arrow (36 px long, as today's arrow). All sizes are screen pixels, so the stack sits outside the wall at any zoom and never overlaps the other face's stack. One pure function `faceHandles(wall, pxToWorld)` in `walls/face-handles.ts` returns both stacks' positions in plan metres; the 2D overlay draws from it and e2e tests read handle positions through it. The arrow on the centre line goes away. A drag on the selected wall's body still moves it (unchanged).
2. **3D handles can be pushed out by screen pixels.** `GizmoHandle` gets an optional `outset: { dir: Vec3; px: number }`: the handle is drawn `px` screen pixels from `at` along `dir`, recomputed per frame like its size (`gizmo.tsx`), and `screenHandles` uses the same drawn position for picking, so the dev hook and e2e see what is drawn. Only used with `dir` along an axis constraint (the face normal), so the drag axis and the grab maths are unchanged. The wall's move arrows get an outset that puts their inner tip `GRIP_PX + 4` px outside the face, and the face plates (decision 5) one that puts their inner side on the face, matching the 2D stack.
3. **Detaching: the selected walls' ends come free, the rest of the corner stays.** A detached corner drag moves only the ends at that corner that belong to selected walls (`detachedEnds(walls, at, selected)` next to `cornerAt` in `walls/corner.ts`); with one wall selected that is that wall's end. It snaps like a corner drag, ignoring only the moving walls, so it can snap back onto the corner it left (which re-joins it) or onto any other end. One `putWalls` edit; undo restores the joint. Two ways in:
   - Desktop: hold Ctrl/Cmd (`modKey`) when the drag on a corner handle starts. (Alt already frees snapping, Shift is decision 4's.)
   - Every screen: a "Lossa hörn" toggle in the wall panel, shown when the single selected wall has a joined end. While on, every corner drag of that wall is detached; it switches off when the selection changes, the floor switches or Escape is pressed. UI state in `wallsStore`.
   - In 3D the corner spheres follow the same rule (same toggle, same modifier, same function).
     No data-model change: a joint is still only coincident ends (M3 decision 3).
4. **Thickness from one face (`setWallFace`).** A pure function in `walls/thickness.ts`: `setWallFace(walls, wallId, side, thickness, mode)` with `mode` `'face'` (the opposite face stays; the centre line moves by half the change towards `side`) or `'symmetric'` (the centre line stays). The centre-line shift goes through `planWallMove`/`applyWallMove`, so joined walls stay connected exactly as with a wall move, and their mitres follow because the outline is derived. Clamped to `MIN_WALL_THICKNESS` (0.02 m) and refused (null) when the move is refused. While snapping is on and Alt is not held, the thickness rounds to whole centimetres unless the face snapped to a target (then the target wins). Openings keep their offsets, rooms are not changed (as with wall moves).
   - **Face snapping** (`walls/face-snap.ts`): the dragged face line snaps, within `SNAP_PX` converted to metres, to the face lines of other walls that are parallel within `PARALLEL_SIN` and overlap it along the wall, and to wall ends (the face line passes through the end). Returns the snapped offset and the target (a face segment or a point) for the overlay to highlight. Shared by 2D and 3D.
   - Symmetric: Shift held when the drag starts (desktop), or a "Symmetrisk tjocklek" toggle in the wall panel (session UI state in `wallsStore`). The panel's thickness field stays.
   - 2D: dragging a grip previews on `overlays` (a `thickness` drag kind in `wallsStore`, like `move`), shows the thickness in cm next to the grip with `ScreenLabel`, highlights the snap target, and commits one `putWalls` edit on release.
5. **Thickness grips in 3D.** Two new handle names `face-left` and `face-right`: a flat plate (new `HandleShape` `'plate'`, 20×6 px, a different colour from the arrows) on each face at mid-length and mid-height, constrained to the face normal, calling `setWallFace` through the same `GizmoDrag` path (`view3d/gizmos/drag.ts`) with face snapping and the same symmetric toggle (Shift or the panel toggle). The preview is the existing floor preview; the label is not shown in 3D (the panel's field updates on release).

## Shared building blocks

| Building block                                                                  | Location                                        | Exists? | Used by |
| ------------------------------------------------------------------------------- | ----------------------------------------------- | ------- | ------- |
| `faceHandles(wall, pxToWorld)`: grip and arrow positions per face (1)           | `features/floorplan/walls/face-handles.ts`      | new     | T0, T2  |
| Handle `outset` in 3D, drawn and picked the same way (2)                        | `features/view3d/gizmos/{handles,gizmo,screen}` | new     | T0, T3  |
| `cornerAt`, `moveEnds`, `putWalls`, `MIN_WALL_LENGTH` (reuse)                   | `features/floorplan/walls/corner.ts`            | exists  | T1      |
| `planWallMove`, `applyWallMove`, `PARALLEL_SIN` (reuse)                         | `features/floorplan/walls/move-wall.ts`         | exists  | T2      |
| `GizmoDrag` / `startGizmoDrag`, preview store, controller (reuse)               | `features/view3d/gizmos/`                       | exists  | T1, T3  |
| `wallsStore` additions: `detach` and `symmetric` toggles, `thickness` drag kind | `features/floorplan/walls/walls-store.ts`       | change  | T1–T3   |

T0 adds the two store toggles (with their reset rules) so T1 and T2 don't both edit the store's shape; T2 adds the `thickness` drag kind.

## Tasks

Common acceptance for every task:

- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has unit tests.
- UI text is Swedish via i18n keys (`walls` section).
- UI works with touch on a 390×844 viewport, with an e2e test.
- The implementer's pre-finish checklist (`.claude/agents/implementer.md`) is done.

### T0 – Setup and face move handles (orchestrator)

- Decisions 1 and 2: `faceHandles`, the 2D move arrows outside each face (grips are drawn in T2), the 3D `outset` and the move arrows pushed out with it; the `wallsStore` toggles. Unit tests for `faceHandles` (stack outside the face at zoom 1 and 500 px/m on a 30 cm wall) and for `screenHandles` with an outset. e2e (390×844 touch and desktop): zoomed in on a 30 cm wall, both arrows are outside the wall and each moves it; the 3D face arrow is picked outside the wall at close zoom.
- README updates (`features/floorplan/README.md` input table; `features/view3d/README.md` handles).

### T1 – Detach a wall end

- **Depends on:** T0
- **Touches:** `apps/web/src/features/floorplan/walls/**` (+ tests), `apps/web/src/features/view3d/gizmos/drag.ts`, `view3d/gizmos/controller.ts` (only to pass the modifier), `apps/web/src/i18n/sv.json` (`walls`), `apps/web/e2e/walls*.ts`, `apps/web/e2e/view3d-gizmos.spec.ts`
- **Read:** decision 3, `features/floorplan/README.md`, `walls/corner.ts`, `walls/corner-handle.ts`, `view3d/README.md` (gizmos)
- **Goal:** decision 3: `detachedEnds`, the modifier on the 2D corner handle and the 3D corner spheres, the panel toggle and its reset rules.
- **Acceptance:** unit tests: one wall's end leaves a three-wall corner while the other two stay joined; two selected walls at one corner both come free; snapping back onto the old corner re-joins; a detached drag that would make the wall too short is refused; the toggle resets on selection change. e2e on 390×844 touch: select a wall at a three-wall corner, turn on "Lossa hörn", drag its end away, see the other two still joined, undo in one step. Desktop: the same with Ctrl held; and in 3D with the toggle.
- **Out of scope:** joining a free end onto the middle of another wall (it snaps there, but no T is created beyond coincident points).

### T2 – Thickness from a face in 2D

- **Depends on:** T1 (both touch `walls/` and the wall panel)
- **Touches:** `apps/web/src/features/floorplan/walls/**` (+ tests), `apps/web/src/i18n/sv.json` (`walls`), `apps/web/e2e/walls*.ts`
- **Read:** decisions 1 and 4, `features/floorplan/README.md`, `walls/move-wall.ts`, `walls/move-wall-handle.ts`
- **Goal:** decision 4: `setWallFace`, face snapping, the grips from `faceHandles`, the `thickness` drag with preview, cm label and snap highlight, Shift and the "Symmetrisk tjocklek" toggle.
- **Acceptance:** unit tests: a free wall (opposite face fixed, centre shifts by half); an L corner and a T (joined walls follow, stay joined); symmetric mode keeps the centre line; minimum thickness; a refused move gives null; centimetre rounding; face snapping to a parallel wall's face, not to one that does not overlap along the wall, not to a non-parallel one, and to a wall end; the snap target beats rounding. e2e on 390×844 touch and desktop: zoomed in, drag one face of a 30 cm wall onto a neighbouring wall's face, see the thickness in the panel change and the opposite face unmoved, undo in one step; Shift drag changes both faces.
- **Out of scope:** 3D; rooms following.

### T3 – Thickness grips in 3D

- **Depends on:** T2
- **Touches:** `apps/web/src/features/view3d/gizmos/**` (+ tests), `view3d/materials.ts`, `view3d/README.md`, `apps/web/e2e/view3d-gizmos.spec.ts`
- **Read:** decisions 2, 4 and 5, ADR 0009, `view3d/README.md`
- **Goal:** decision 5: the `plate` shape and material, `face-left`/`face-right` handles with outset, their `GizmoDrag` calling `setWallFace` with face snapping and the symmetric option.
- **Acceptance:** unit tests for the drag mapping (face drag keeps the opposite face, symmetric keeps the centre, snapping to a face within reach). e2e on 390×844 touch and desktop: select a wall in 3D, drag its left plate outwards, see the new thickness in the panel and the right face unmoved, undo in one step. Preview time per move on the large synthetic project stays within the M9b gizmo budget (`gizmos/perf.test.ts`).
- **Out of scope:** a thickness label in 3D.

### T4 – End-to-end and results (orchestrator)

- Full suite including e2e; screenshots of the handle stack in 2D (laptop and phone, zoomed in) and of the 3D gizmo; results and follow-ups in this file; open the PR.

## Progress

- **T4 done** (below).
- **T3 done** (reviewed, approved; the orchestrator removed a duplicated e2e helper).
- **T2 done** (reviewed, approved; orchestrator fixed: a snap target below the minimum thickness is dropped, and symmetric drags snap to joined walls. Left for T4: e2e reads grip positions through `faceHandles`; check grip reach on a phone by hand).
- **T1 done** (reviewed, approved; review minors fixed by the orchestrator: one shared `fields/checkbox-field.tsx` for the snapping and wall switches, README rows for detaching).
- **T0 done.** `faceHandles` and the 2D arrows outside each face; 3D `outset` (`drawnAt` in `gizmos/screen.ts` places and picks), move arrows pushed out 32 px; `wallsStore.detach` (reset on selection or floor change; Escape with a selection clears it, which resets it) and `wallsStore.symmetric`. e2e: the 2D face arrows at 500 px/m with mouse and finger. The 3D close-zoom check is a unit test (`screen.test.ts`: drawn and picked 32 px out at 0.3, 3 and 30 m) instead of an e2e, since e2e can't place the 3D camera. e2e here runs on a scratch config without Supabase (Docker images can't be pulled in this environment), so only the `dev/synthetic` specs run.

## Order and parallelism

One agent at a time (ADR 0005).

| Step | Task              |
| ---- | ----------------- |
| 0    | T0 (orchestrator) |
| 1    | T1                |
| 2    | T2                |
| 3    | T3                |
| 4    | T4 (orchestrator) |

Each task: implementer → reviewer → fixes if needed → orchestrator merges into the milestone branch and runs the suites.

## Results (T4)

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (1129 tests) and `pnpm build` pass. No schema, database, repository or auth change, so the Supabase suites were not needed; the local stack could not run in this environment anyway (its Docker images can't be pulled), so the e2e specs that sign in (`ai-import`, `background`, `facit-export`, `photos`, `projects`, `tracing`) were not run. All 49 tests in the other 17 specs (`dev/synthetic`) pass on a scratch config without Supabase; CI runs the full suite.
- Preview per pointer move on the busiest floor of the large synthetic project (`PERF_BUDGET=1`): 3D face-plate drag about 5 ms, wall move 4 ms, opening top 4 ms (budget 16 ms). `dragWallFace` alone about 0.3–0.4 ms.
- Grip reach on a phone, checked by hand with touch drags at 300 px/m: with only its 6 px shape a finger grabbed the grip within ±3 px of its middle, and 6 px out it took the move arrow. The grip now has a 12 px hit stroke: it is grabbed from 9 px inside to 8 px outside its middle, and the arrow from 10 px out. The phone e2e presses 7 px out.
- e2e specs now read handle positions from the app's own `faceHandles` (`e2e/walls-view.ts` `faceStacks`) instead of copying its pixel sizes, and assert the arrows lie outside the wall.
- Decisions taken during the tasks: a detached drag in 2D frees the selected walls plus the dragged handle's wall; modifiers (Ctrl/Cmd, Shift) are read once at the press; a snapped face beats centimetre rounding; a snap target that would need less than the minimum thickness is dropped; symmetric drags snap to joined walls (they stay put); the face offset passed to `dragWallFace` is the signed distance along the left normal from the original centre line; in 3D both plates use the left normal as their axis and arrows win a tie with plates at the arrow's tip; the 2D grip is drawn over its arrow; the cm label sits beyond the hidden arrow; "Symmetrisk tjocklek" shows whenever one wall is selected, "Lossa hörn" when it has a joined end. One shared `CheckboxField` now serves the snapping and wall switches.

## Follow-ups (known, not in this milestone)

- In 3D the face plates are hard to see when the wall is small on screen or seen from above (they stand on the face, so from above they are edge-on). A plate that turns towards the camera, or a larger one on touch, would help.
- The phone test in `view3d-gizmos.spec.ts` fails about one run in five with "No item with its gizmo in view", already before M9c (the first tap seems to come before the 3D view has settled).
- Rooms still don't follow when a wall moves or changes thickness (M9b follow-up).
- A freed wall end dropped on the middle of another wall snaps there but forms no T beyond the coincident point.
