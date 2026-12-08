# M9d – Align floors

Status: **implemented**; results below. Waits for the person's check on their own house (Done when). Milestone branch: `claude/amazing-cannon-fru3y9` (this session's branch; task branches `m9d/t<k>-<slug>` merge into it).

From PLAN.md: each floor is drawn on its own plan image, so its plan coordinates have their own origin and rotation, and floors that are stacked in 3D don't line up. Add a per-floor placement in the building and a tool to set it.

- **Data:** an optional `placement: { offset: Pt; rotation: number }` on `FloorData` (plan coordinates → building coordinates; absent = identity), with a schema-version bump and migration. The floor's own walls, devices and background stay in its plan frame, so aligning never rewrites geometry. One function in `packages/core/geometry` maps floor points to building points; the 3D view, cross-floor routes (M10) and agent tools (M15) use it, nothing else does its own transform. Record the choice (stored transform rather than moving every item) in an ADR.
- **Tool:** "Linjera våning" in the floor's panel. Pick a reference floor in the same building (default: the one below); it is drawn as a faded underlay in the 2D editor, transformed into this floor's frame. Pick two point pairs (e.g. two outer corners or the stairwell) on this floor and on the underlay, snapping to wall ends on both; code computes rotation and offset. If the two distances differ by more than a few percent, the scales disagree: say so and offer to rescale this floor instead of hiding the error. Fine-tune by dragging and rotating the underlay, with snapping. Elevation is set in the same panel, defaulting to the reference floor's elevation plus its height.
- **3D:** floors render at their placement. Selecting a floor in the tool highlights both floors in 3D so the match can be checked there.
- One undoable edit per alignment; floors in different buildings are not aligned to each other (site placement is later).

**Done when:** the two floors of our own house, traced from two separately scaled and rotated images, line up in 3D so the outer walls and the stairwell match within about 5 cm; the alignment survives a reload, is undone in one step, and works on a laptop and a phone.

## Planning notes (agents skip)

Where we start:

- `FloorData` has `elevation` and `height` but no horizontal placement; `CURRENT_SCHEMA_VERSION` is 1 for floors and projects, with no migration steps yet (`core/migrations/migrate.ts`). The DB stores `schema_version` as a column from `data.schemaVersion`; no SQL change is needed.
- No UI edits a floor's elevation or height today (`updateFloor` only takes `name` and `sortOrder`; `reorderFloors` restacks elevations). There is no "floor panel" in the editor; the closest thing is the setup tools (Bakgrund, Skala) in the `setup` tool group, which open a panel.
- The scale tool (`background/tools.ts`) is the existing "pick two points, then act" flow; `rescale.ts` + core `scaleFloor` already grow a floor's drawing about a pivot, and core `transformAbout` grows the image about a pixel.
- 3D: each floor is a `<group position={[0, base, 0]}>` (`scene.tsx`); the scene registry keeps `base` per floor and the gizmo controller builds pointer rays with it (`pointerRay(…, base)`), so a floor transform has to reach picking, gizmos, the dev hook and `stackedBounds`, not only the group.
- `snapPoint(floor, p, options)` takes any `SnapFloor`, so snapping to the underlay is `snapPoint` on the reference floor's walls mapped into this floor's frame.
- Nothing does cross-floor geometry yet (M10 routes, M15 tools come later), so the only consumer today is the 3D view.

Options considered: moving every item of the floor into building coordinates (rejected by PLAN: it rewrites geometry, breaks the floor's link to its plan image, and one alignment would be a huge patch); a full similarity (with scale) as the placement (rejected: a floor's scale is a fact about its plan image and belongs in `scale`; a mismatch is shown and fixed by rescaling, not hidden in the placement).

## Design decisions for this milestone (approve with the plan)

1. **Placement = rigid transform, same convention as the background.** `FloorData.placement?: { offset: Pt; rotation: number }`. A plan point `p` of the floor is at `offset + R(rotation) · p` in building coordinates, `rotation` in degrees, clockwise on screen (x right, y down), about the plan origin, the same sense as `background.rotation` and devices. Absent = identity. Building coordinates are the plan frame of a floor with no placement, so an existing single-floor project and the ground floor keep exactly their coordinates. z is untouched (`elevation` stays). Schema version 2 for floors and projects (one shared constant); both migration steps are the identity (the field is optional), each with a test. ADR 0013 records the stored-transform choice and the convention.
2. **One module maps frames: `core/geometry/floor-frame.ts`.** The schema type is `FloorFrame` (`FloorPlacement` is the device placement). `toBuilding(frame, p)`, `fromBuilding(frame, p)`, `composeFrames(outer, inner)`, `invertFrame`, `relativeFrame(from, to)` (maps points of floor `from` into floor `to`'s plan frame: `inverse(to) ∘ from`), `translationFrame`, `rotationAbout(pivot, degrees)` and `fitTwoPairs(first, second)`: two pairs `{ here, there }` → the rigid frame whose rotation matches the pairs' directions and which meets their midpoints (a scale difference is split evenly between the pairs), plus `scaleRatio = |there₂ − there₁| / |here₂ − here₁|` and `pivot` (the midpoint of the `here` points). Everything else (2D underlay, 3D, later M10/M15) calls these; no other code builds a rotation for a floor. It is about twenty lines of standard 2D maths, so no library and no separate ADR (ADR 0013 notes it).
3. **The tool is a setup tool, "Linjera våning", with its own panel.** A `Tool` in the `setup` group (next to Bakgrund and Skala, shortcut `l`), always listed; without another floor in the building its panel says so and taps do nothing. Its panel (`PanelSection`, header summary e.g. "Mot Plan 1 · 2,4° · 0,12 m") holds: the reference floor (`SelectField`, floors of the same building except this one, default the one directly below, else the one directly above), the elevation (`DecimalField`, with a "Sätt ovanpå referensen" button that sets reference elevation + reference height; the elevation is saved on commit as its own edit, like every field), the pair picking state, and the result. Chosen over a panel in the floor manager because picking points needs the canvas.
4. **Underlay.** While the tool is active, the reference floor's walls (outline from `wallOutline`, no openings, devices or background) are drawn on a layer under this floor's walls, transformed by `relativeFrame(ref.placement, this.placement)` as one Konva group transform, faded in the `align.reference` canvas token. Rooms of the reference floor are drawn as faint outlines only. Leaving the tool removes it.
5. **Picking pairs: four taps, alternating, each snapped to its own floor.** Step 1: a point on this floor (snaps with `snapPointer` to this floor's wall ends only); step 2: the matching point on the underlay (snaps with `snapPoint` on the reference walls mapped into this frame, wall ends only); steps 3 and 4 likewise. The panel says which step is next; the picked points are numbered markers (1, 1′, 2, 2′) with a line between each pair; a tap on a placed marker drags it (handle, same snapping). After step 4 the panel shows the result: rotation and shift, and the two distances. Applying is a button ("Linjera"), not automatic, so a wrong tap can be fixed first. Applying writes one edit: this floor's new `placement` (`fitTwoPairs`, composed with the current placement) (the elevation is not part of it, see decision 3). Escape / "Börja om" clears the picks.
6. **Scale mismatch is shown, never hidden.** If `|scaleRatio − 1| > 1 %` (5 cm over 5 m), the result says "Avstånden skiljer sig med 3,2 %: våningarnas skalor stämmer inte" in the warning colour and offers "Skala om denna våning" next to "Linjera ändå". Rescaling grows this floor's drawing (core `scaleFloor`), its `scale.metresPerPixel` and its background (`transformAbout`, so the image stays under the drawing) by `scaleRatio` about the fit's `pivot` (the midpoint of this floor's picks, so the pairs then meet exactly), combined with the placement in the same edit. That rescale is the core edit `rescaleFloor(floorId, factor, pivot)`, and the existing scale-tool rescale (`rescale.ts`) keeps using `scaleFloor`; the two differ in whether the image grows too, so they are not merged.
7. **Fine-tuning: drag and rotate the underlay, each drag one edit.** With no pick in progress, the underlay shows a move handle (the `move` glyph at its bounds' centre) and a rotate handle (the furniture rotate knob look) via `HandleSpot`/`HandleGlyph`. Dragging moves or turns the underlay on screen; what is stored is the inverse change on this floor's `placement` (`composeFrames` with `translationFrame` / `rotationAbout` about the underlay's centre), previewed live and applied as one edit on release. Move snapping: the underlay's wall ends snap to this floor's wall ends (`SNAP_PX` reach); rotation snaps to whole 0,1° steps and to angles where an underlay wall is parallel to one of this floor's walls (within 1°). Alt / the snapping toggle frees both. The label shows the shift in cm or the angle in degrees.
8. **3D: floors drawn at their placement.** A floor's group gets the placement as a transform (offset and rotation about z, in addition to `base`). The registry keeps a floor's `frame` (`{ base, placement }`) instead of `base`, and every path from world to floor coordinates goes through it: pointer rays for picking and gizmos, `screenPosition` in the dev hook, `stackedBounds` for zoom to fit. Geometry builders stay in floor-local coordinates and are not rebuilt when the placement changes. While the align tool is active, the 3D view shows this floor and the reference floor (overriding the floor menu until the tool is left) and tints their walls with the `align.floor` and `align.reference` tokens, so the match can be checked in split view.
9. **Same building only.** The reference list has only floors of this floor's building; there is no cross-building alignment.

## Shared building blocks

| Building block                                                                                                                                                                                            | Location                                       | Exists?  | Used by    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------- | ---------- |
| `FloorData.placement` (`FloorFrame`), schema v2, identity migrations                                                                                                                                      | `core/schemas/documents.ts`, `core/migrations` | yes (T0) | all        |
| Frame maths: `toBuilding`, `fromBuilding`, `composeFrames`, `invertFrame`, `relativeFrame`, `translationFrame`, `rotationAbout`, `fitTwoPairs`, `normalizeDegrees` (moved from `background/placement.ts`) | `core/geometry/floor-frame.ts`                 | yes (T0) | T1, T2, T3 |
| `wallsInFrame(walls, frame)`: another floor's walls mapped into this frame (a `SnapFloor` for underlay snapping)                                                                                          | `core/geometry/floor-frame.ts`                 | yes (T0) | T1, T2     |
| Edits `setFloorFrame(floorId, frame \| null)`, `setFloorElevation(floorId, elevation)`, `rescaleFloor(floorId, factor, pivot)`                                                                            | `core/edits/ops.ts`                            | yes (T0) | T1, T2     |
| Align UI state (`alignStore`: `floorId`, `referenceFloorId`, `picks`), `referenceCandidates`, `defaultReference`, `nextPick`, `pickIsOnUnderlay`, `alignmentFrom`, `SCALE_MISMATCH`                       | `features/floorplan/align/align-store.ts`      | yes (T0) | T1, T2, T3 |
| Canvas tokens `align.floor`, `align.reference` (both themes)                                                                                                                                              | `ui/theme/tokens.ts`                           | yes (T0) | T1, T3     |
| i18n section `align` (extend as needed)                                                                                                                                                                   | `i18n/sv.json`                                 | yes (T0) | T1, T2     |
| Handles, labels, snapping                                                                                                                                                                                 | `canvas/handle-*`, `snapping/`                 | yes      | T1, T2     |
| ADR 0013 (floor placement)                                                                                                                                                                                | `docs/decisions/0013-floor-placement.md`       | yes (T0) | all        |

## Tasks

Common acceptance for every task:

- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has unit tests.
- UI text is Swedish via i18n keys.
- UI works with touch on a 390×844 viewport, with an e2e test; new UI around the canvas is covered by `expectStableViewport`.
- The implementer's pre-finish checklist (`.claude/agents/implementer.md`) is done.

### T0 – Setup (orchestrator)

- Everything in "Shared building blocks" marked T0, with unit tests (frame round trips, `relativePlacement` against `toBuilding`, `fitTwoPairs` on rotated/shifted/scaled pairs and on coincident points, migrations v1→v2, the three edits and their undo through `applyEdit`).
- ADR 0013; `AGENTS.md` data model rules: "a floor's plan frame maps to building coordinates only through `core/geometry/floor-frame.ts`".
- The `align` folder with an empty extension registered in `extensions.ts`.

### T1 – Align tool: reference, underlay, pairs, apply

- **Depends on:** T0
- **Touches:** `features/floorplan/align/**`, `extensions.ts`, `i18n/sv.json` (`align` section), `apps/web/e2e/align.spec.ts`
- **Model:** opus
- **Review:** yes
- **Read:** decisions 1–6, 9; ADR 0013; `features/floorplan/README.md` § Tools, § Panels and actions, § Handles
- **Goal:** the tool, its panel, the underlay layer, the four-tap pair picking with snapping and draggable markers, the result with the scale check, applying (with optional rescale) as one edit, and the elevation field.
- **Acceptance:** on a two-floor fixture whose upper floor is drawn rotated by 30° and shifted, picking two corner pairs and applying makes the underlay's walls coincide with this floor's (unit test on the store logic, e2e on 390×844); a 5 % scaled fixture shows the warning, and "Skala om" then aligns within 1 mm; one undo restores the previous placement (and scale); the alignment survives a reload (e2e against the local stack).
- **Out of scope:** fine-tune handles (T2), 3D (T3).

### T2 – Fine-tune by dragging and rotating the underlay

- **Depends on:** T1
- **Touches:** `features/floorplan/align/**`, `apps/web/e2e/align.spec.ts`
- **Model:** opus
- **Review:** yes
- **Read:** decisions 1, 2, 7; `features/floorplan/README.md` § Handles, Handle look and layout
- **Goal:** move and rotate handles on the underlay, with snapping, live preview, a measurement label, and one edit per drag.
- **Acceptance:** unit tests for the drag → placement mapping (moving the underlay by d moves this floor's building position by −d; rotating about the centre keeps the centre fixed) and for both snaps; an e2e drag on 390×844 moves the underlay and undo restores it in one step.
- **Out of scope:** 3D.

### T3 – Floors at their placement in 3D

- **Depends on:** T0 (independent of T1/T2 except the align store)
- **Touches:** `features/view3d/**`, `apps/web/e2e/view3d*.spec.ts`
- **Model:** opus
- **Review:** yes
- **Read:** decisions 1, 2, 8; ADR 0008, 0009; `features/view3d/README.md` § Geometry, § Rendering
- **Goal:** draw each floor at its placement; picking, gizmos, dev hook and zoom to fit through the floor's frame; the align highlight.
- **Acceptance:** a floor with a placement is drawn where `toBuilding` puts its points (unit test on the frame → three.js transform); tapping a wall on a rotated floor selects it and a gizmo drag on it changes the wall as on an unplaced floor (e2e); changing only the placement rebuilds no floor geometry (`buildCounts`); with the align tool active, both floors are shown and tinted.
- **Out of scope:** 2D.

### T4 – End-to-end and results (orchestrator)

- Full suites, a phone and laptop pass over the flow, README updates (`floorplan/README.md` § Align, `view3d/README.md` frame note), results and follow-ups in this file. Then the person aligns the two floors of their house (Done when).

## Order and parallelism

One agent at a time (ADR 0005). T0 → T1 → T3 → T2 → T4. T3 could pair with T1 (disjoint Touches), but runs after it to stay within the plan limits.

## Results (T4)

- **Built:** T0 (schema v2 with `FloorData.placement`, `core/geometry/floor-frame.ts`, edits `setFloorFrame` / `setFloorElevation` / `rescaleFloor`, ADR 0013), T1 (the "Linjera våning" tool: reference floor, faded underlay, four snapped picks, scale check at 1 %, "Skala om denna våning", one edit), T3 (floors drawn at their placement in 3D; picking, gizmos, dev hook and zoom to fit through the floor's frame; both floors shown and tinted while aligning), T2 (move and turn handles on the underlay with snapping to corners, parallel walls and 0,1° steps; one edit per drag).
- **Changed at review:** the elevation field saves on commit as its own edit instead of only with an alignment (it silently did nothing otherwise); the 3D mesh cache drops a floor's entry when its meshes are disposed; `underlayFrame` is the one place the underlay's frame is computed; the panel hint mentions fine-tuning.
- **Bug found on the way:** running the 3D gizmo suite on a placed floor showed that `handleAxis` ignored the floor group's rotation; fixed in T3.
- **Suites:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (165 files, 1332 tests), `pnpm build` and `pnpm test:db` pass. `pnpm test:e2e`: 95 passed, 3 failed; the three are `ai-import.spec.ts` (×2) and `photos.spec.ts`, which need the `ai-pass` edge function, and in this cloud container the edge runtime cannot load its npm dependencies (the container's HTTPS proxy certificate is not trusted inside the edge-runtime Docker image). M9d does not touch the function. `pnpm test:integration` fails its `ai-pass` half for the same reason; the repository half passes. Every align and 3D spec passes, on phone and desktop.
- **Performance:** on the large synthetic project, mapping the underlay's walls takes about 0,4 ms, snapping a pick about 0,03 ms, and each fine-tune pointer move about 0,3–0,5 ms. Changing only a placement rebuilds no 3D geometry.

## Follow-ups (known, not in this milestone)

- The 3D view follows the stored placement, not the live fine-tune draft while a handle is dragged.
- The rotate knob uses the `resize` dot look, like the furniture and background knobs; a `rotate` action in `HANDLE_LOOK` would give all three a dedicated glyph.
- `areaDot` is a generic dot spot used outside `areas/`; it could move to `canvas/`.
- Run the AI e2e specs where the edge runtime can reach npm (locally or in CI).
