# Floor editor

`floor-editor.tsx` is the page body. It has a top bar of fixed height (`editor-top-bar.tsx`, ADR 0012: back, the floor name that is also the floor switcher, the view switch, the save status icon and the app menu from `app/app-menu.tsx`, the same as on the list pages; editor routes that show no floor, such as loading or not found, use `EditorMessage`, which keeps back, save status and menu) and the `EditorWorkspace` (`canvas/editor-workspace.tsx`), which holds the toolbar, the Konva canvas, the 3D view, the floating buttons and the side panel. ADR 0006 explains the design.

The workspace has two layouts, switched at `md` (`useIsDesktop` in `ui/use-media-query.ts`), and neither changes the canvas's size while editing (ADR 0012):

- **Phone:** the canvas, then the bottom toolbar (`canvas/bottom-toolbar.tsx`, 56 px over the safe area). It has one button per `bar` group in `TOOL_GROUPS`, Select first, then "Mer". A group's button shows the active tool if it is in the group, else the group's last used tool this session (`toolMemory`), else its `primary` tool, else its first (`shownTool` in `canvas/tool-groups.ts`). A tap uses that tool; a tap while it is active, or a long press, lists the group's tools. "Mer" lists the tools of the other groups and the menu actions. Panels are in the bottom sheet (`ui/sheet.tsx`), which opens at peek for each new selection or panel and is gone while no panel shows. Undo and redo float at the top right; zoom to fit floats at the bottom right just above the sheet at peek.
- **Desktop:** the toolbar above the canvas (`canvas/toolbar.tsx`) shows every tool, in the same groups, with "Mer" for the menu actions. Panels are a floating card at the top right. Undo, redo and zoom to fit float at the bottom left.

`toolbarLayout` (`canvas/tool-groups.ts`) sorts the registered tools into groups and keeps undo, redo and zoom to fit (`FLOATING_ACTIONS`) out of "Mer"; every other registered action is a "Mer" entry. Zoom to fit floats only while the 2D canvas shows; the 3D view has its own at its top left.

The view mode (`view-mode.ts`, `?view=2d|3d|split`) shows the Konva canvas, the lazy-loaded 3D view (`features/view3d/`, ADR 0008) or both side by side on screens `md` and wider; on phones split shows only 3D. The page passes `onOpenFloor(floorId)` to the editor, which the floor switcher and a tap on another floor in 3D use: the editor route navigates to the floor's URL, the dev synthetic page sets `?floor=`, and both keep the other search parameters. The synthetic page saves nothing unless `?save=memory`: then it autosaves to an in-memory repository (`dev/synthetic-save.ts`) whose saves e2e tests can hold, fail or overtake as another user would (`e2e/layout.spec.ts`).

## State

- **Model** (`@/model/store`): the project. Change it only with `modelStore.getState().apply(edit)` using the edit operations in `@el-karta/core`; undo, redo and saving follow from that.
- **Editor** (`editor-store.ts`): active tool, selection, viewport, canvas size, render window and the polyline being drawn (`drawing`). It is UI-only and is never undone or saved.

## Adding a feature

Each feature lives in its own folder (`walls/`, `areas/`, `openings/`, …) and exports one `EditorExtension` (`canvas/extension.ts`). Register it with one line in `extensions.ts`. `canvas/` holds only infrastructure and the select tool, so a feature never needs to change it. (The select tool's box reads devices' marks from `features/devices/device-marks.ts`; when a second feature needs box-selectable marks, this becomes an `EditorExtension` registration.) `walls/` and `areas/` are working examples.

```ts
// walls/extension.ts
export const wallsExtension: EditorExtension = {
  id: 'walls',
  tools: [wallTool], // toolbar button + pointer callbacks
  handles: [wallEnd], // draggable points
  layers: [
    { id: 'walls', layer: 'walls', order: 0, Component: WallsLayer, bounds: wallsBounds },
    { id: 'wall-draft', layer: 'overlays', order: 0, Component: WallDraft },
  ],
  panels: [{ id: 'wall-props', order: 10, visible: hasWallSelected, Component: WallPanel }],
};
// extensions.ts
export const extensions = [baseExtension, areasExtension, wallsExtension];
```

`floats` are small DOM controls over the top left of the 2D canvas, ordered like panels (a chip, a status pill); they never resize the canvas. Ids must be unique across extensions (tools, actions, handles, panels, floats, layer content), and so must shortcuts. `resolveExtensions` throws on a clash.

### Tools

A `Tool` names its toolbar `group` (one of `TOOL_GROUPS`; a new group is an edit there) and may mark itself the group's `primary` tool, the one a phone shows before any other tool of the group is used. It gets pointer callbacks with a `CanvasPointer`: `world` (metres), `screen` (pixels), `kind` (mouse, pen or touch), modifier keys and `onHandle`.

- `onHover` (mouse and pen only) and `onLeave` (the pointer left the canvas).
- `onTap`, and `onDoubleTap`, which replaces the second tap and falls back to `onTap`.
- `onDragStart`, `onDrag`, `onDragEnd`, `onDragCancel`. A drag the tool does not take (no `onDragStart`, or it returns false) pans the view, so one-finger drags pan on phones.
- `onLongPress` (touch only): a finger held still for `LONG_PRESS_MS` (`ui/use-long-press.ts`, 500 ms). `canvas/` owns the timing; movement past the drag threshold first, or a second finger, means there is none. Return true to take it: the phone vibrates (`navigator.vibrate`, where there is one), no tap follows on release, and a drag from the same press calls `onDragStart` with `p.afterLongPress` (even when it started on a handle). Return false and the press goes on as a tap, drag or pan.
- `onKeyDown` sees every key first; returning true stops the default handling.
- A tool with `hidden: true` has no toolbar or "Mer" entry; an action starts it (the device paste tool).
- `onDeactivate` is called before switching to another tool, on Escape and on floor switch. Reset your preview state there.

Preview state:

- A polyline or polygon in progress goes in `editorStore` (`setDrawing({ points, hover })`) and is drawn from a layer on `overlays`. Tool switch, floor switch and Escape clear it. A tool may commit the points in `onDeactivate` instead of discarding them, as the wall tool does on Escape, tool switch and floor switch (it remembers the floor it started on, because a floor switch calls `onDeactivate` with the new floor's context). The room and zone tools do the same with a polygon of three or more corners that passes `polygonProblem`; any other unfinished polygon is dropped, with a notice saying why.
- Any other preview (a snap marker, the wall and offset an opening would land on) goes in a small store in your feature folder, reset in `onDeactivate` and `onLeave`.
- Why a tap did nothing goes over the canvas with `CanvasNotice` (`canvas/canvas-notice.tsx`), drawn from a layer on `overlays`, never in the flow around it; the areas and the power connect tool use it.
- A tool that must outlast a floor switch (the power connect tool) keeps its state in its own store and clears it when another tool takes over (an `editorStore` subscription on `tool`), not in `onDeactivate`, which a floor switch also calls.

**The select tool (M7 decision 1):** a tap selects, Shift or Ctrl/Cmd + tap toggles. A mouse or pen drag that starts on no handle draws a box (`canvas/box-select.ts`, drawn on `overlays` by `BoxSelectOverlay` in the token `selection.box`, kept in `box-select-store.ts`); on release the items in it replace the selection, or join it with Shift or Ctrl/Cmd. Drawn left to right the box picks what lies fully inside it, right to left (dashed) what it touches. `itemsInBox(floor, marks, box, mode)` picks devices by their marker, or their footprint when drawn at their own size, never devices inside a container; with no device in the box it picks walls (their band of `thickness`), openings, rooms and zones. With a finger, one finger still pans; a long press toggles the item under it, and on empty canvas lets the drag that follows draw a box, whose items join the selection. A selection of more than one item adds the `selection-summary` panel with the count and how to select more.

Escape first cancels a drag in progress. If `onKeyDown` does not handle it, it then clears the drawing, then the selection, then returns to the select tool.

**Tolerances:** give snap and hit distances in pixels and convert them with `ctx.pxToWorld(px)`, so they feel the same at every zoom. Use a larger value for `p.kind === 'touch'`.

**Snapping:** snap a pointer with `snapPointer(p, ctx, options)` from `snapping/snapping.ts`. It wraps core `snapPoint` (wall ends, midpoints and centrelines, grid lines, angle steps from `from`, extra `points`) with the shared pixel reach `SNAP_PX` (point targets are caught within exactly that many pixels at every zoom; a wall's centre line within that many pixels of its face), and returns the free point while Alt is held or the snapping toggle (`SnappingToggle`) is off. Draw the result with `SnapMarker` (`snapping/snap-marker.tsx`).

**Validation:** `floorIssues(floor)` (`validation/floor-issues.ts`) validates a floor once per edit and is cached per floor data. Features filter it for their items, as `walls/wall-issues.ts` and `areas/area-issues.ts` do, and draw flagged items in their severity's colour (`issue.error`, `issue.warning` from `useCanvasColors()`). List the issues of the selected items in their side panel with `IssueList` (`validation/issue-list.tsx`), after grouping them with `summarizeIssues`. Openings whose wall is missing (`opening.wall-missing`) are not drawn, since there is no wall to place them on; the editor removes a wall's openings with the wall, so only imported or remote data has them.

**Handle look and layout (ADR 0012):** every 2D handle is a `HandleSpot` (`canvas/handle-layout.ts`: an action, a point in metres and a direction) drawn by `HandleGlyph` (`canvas/handle-shapes.tsx`) with the look of its action in `ui/theme/handles.ts` (`HANDLE_LOOK`): a single arrow pointing away from a wall face (move), a double arrow (an opening's slide), a dot (an edge or a corner), a bar on a face (thickness), a ring (a corner while detaching). Glyphs keep their size on screen, have a halo in the canvas background colour, are drawn larger while dragged (`pressed`) and faded while another is (`faded`). Each glyph's hit area is a capsule from `glyphHit`, at least `HANDLE_SIZE.touchHit` across for a fingertip; `touchGap` measures two handles' touch areas, and the layout functions push handles apart in screen pixels until they no longer meet (a 1 m wall at default zoom included, `walls/face-handles.test.ts`). An area edge shows its midpoint dot (insert a corner) only while that dot's touch area clears both corner dots' (`showsMidpoint` in `areas/midpoint.ts`; an edge of `4 × touchReach('resize')` = 92 px, 2.3 m at the default zoom). While a handle is dragged, `HandleLabel` shows the measurement next to it (`ScreenLabel` as a pill) and, under it, what the drag snapped to (`snapping/snap-label.ts`: Vägg, Hörn, Mitt, Rutnät, Vinkel).

**Wall handle modes (decision 11):** a single selected wall shows one set of handles at a time, chosen in its panel (`walls.handleMode`: Flytta, Tjocklek, Hörn; `WALL_HANDLE_MODES` in `ui/theme/handles.ts`; on a phone as icons in the panel's header row, so it shows with the sheet at `peek`) and kept in `wallsStore.mode`, which goes back to `move` when the selection or the floor changes. `wallHandles` (`walls/face-handles.ts`) gives the mode's handles; the 3D gizmo shows the same sets. Desktop modifiers (Shift, Ctrl/Cmd, Alt) work in every mode: a press on the selected wall's body or move arrow goes through `wallPressAction` (`walls/move-wall-handle.ts`), which drags a wall end the mouse or pen presses within `END_GRAB_PX` of (any pointer with Ctrl/Cmd, then detached; invisible press areas on the ends, `EndGrabs` in `walls-overlay.tsx`, keep the walls joined there from taking the press), and changes the thickness on both faces with Shift on a move arrow; otherwise it moves the wall. A drag the mode does not show draws the handles of the mode it belongs to while it lasts.

**Wall face handles:** `faceHandles` lays out, outside each face at the wall's midpoint, the thickness bar on the face and the move arrow a gap (`FACE_GAP_PX`) further out, in screen pixels so both stay outside the wall at any zoom. The 3D gizmo uses the same sizes. A face drag goes through `dragWallFace` (`walls/thickness.ts`), shared with the 3D plates: the face is placed by its signed offset along the wall's left normal from the original centre line, snapped by `snapFace` (`walls/face-snap.ts`, reach in metres) to parallel faces and wall ends, and applied by `setWallFace`, which moves the centre line as a wall move so joined walls follow.

**Opening moves and resizes** are pure functions in `openings/resize.ts`, shared by the 2D handles and the 3D gizmos: `slideOpeningTo`, `moveOpeningEdge` (`start` is the edge at `offset`, `end` the one at `offset + width`), `setOpeningTop` and `setOpeningSill` (windows only, keeping the top). Each takes an `OpeningFrame` (the wall, the other openings on it and the floor height, from `openingFrame`), clamps to the wall, its height, the neighbours and the minimum sizes, and rounds the changed value to whole centimetres when asked (2D asks while snapping is on and Alt is not held).

**Rooms and zones follow wall centrelines.** A room polygon, whether filled from walls (`fillRoom` in core) or drawn with snapping, runs along the centre lines of the walls around it, so its area includes half the thickness of those walls and neighbouring rooms share their sides. See ADR 0006.

### Handles (draggable points)

Do not use Konva `draggable` or attach pointer listeners to shapes. Register a `Handle` and spread `handle(spec, payload)` (`canvas/hit.ts`) on the Konva node:

```tsx
const wallEnd: Handle<{ wallId: Id; end: 'a' | 'b' }> = {
  name: 'wall-end',
  onDrag: ({ wallId, end }, p, ctx) => {
    /* preview at p.world */
  },
  onDragEnd: ({ wallId, end }, p, ctx) => {
    /* modelStore.getState().apply(...) */
  },
  onDragCancel: ({ wallId }) => {
    /* drop the preview */
  },
};
// In the layer component; see "Sizes in pixels" below for `scale`.
const scale = useEditorStore((s) => s.viewport.scale);
<Circle {...handle(wallEnd, { wallId, end: 'a' })} x={a.x} y={a.y} radius={6 / scale} />;
```

A node can be both selectable and a handle, e.g. an opening you select by tapping and slide by dragging. Plain spreading would keep only the last `name`, so merge the two with `nodeProps`:

```tsx
<Line {...nodeProps(selectable('openings', o.id), handle(openingSlide, { id: o.id }))} … />
```

The select tool selects such a node on tap. A tap on a bare handle, such as a wall end, keeps the current selection.

A drag that starts on a handle goes to that handle, whichever tool is active. It gets the same threshold, pointer capture and cancellation (Escape, a second finger, unmount) as any drag. A tap on a handle still reaches the tool with `p.onHandle` set; the select tool ignores it. Touch presses find handles within a fingertip's radius. `dev/` has a test handle (open `/dev/synthetic/small?test-handle`) that the e2e tests drag.

### Layer content

`CANVAS_LAYERS` sets the drawing order: `background`, `grid`, `areas`, `walls`, `openings`, `overlays`. A `LayerContent` component renders Konva nodes in world coordinates (metres, y down) and gets `ctx` (floor id, `itemAt`, `pxToWorld`, `zoomToFit`, and `openFloor(floorId, selection)`, which opens another floor with something selected there, as the floor switcher does). The optional `bounds(floor)` adds to zoom to fit.

- **Culling:** read `useRenderWindow()` and filter with `createCuller(boundsFn)` (`canvas/culling.ts`). The window is larger than the view and changes rarely, and it is deferred, so panning neither re-renders React nor stalls when new shapes come into view. The culler returns the same array while the same items are visible, so a window change that shows nothing new changes nothing downstream.
- **Rendering many items:** memoize per-item shape components (`memo`), and build the layer's element list in one `useMemo` over the culled items, as `walls/walls-layer.tsx` does. A render window change first re-renders the layer with the old (deferred) window; the memoized list makes that render free. Keep per-pointer-move state out of the model layers: hide the dragged item there while the drag lasts and draw its preview on `overlays`, as walls (`moving`), openings (`dragged`) and areas (`ReshapedArea` in `areas/area-overlays.tsx`) do, so a drag redraws only the overlays.
- **Sizes in pixels:** strokes use `strokeScaleEnabled={false}`. For anything else:
  - Many nodes of constant screen size (labels, markers) read the zoom when Konva draws them, with a `Shape` whose `sceneFunc` divides by `shape.getAbsoluteScale().x`, so zooming never re-renders them. Use `ScreenLabel` (`canvas/screen-label.tsx`) for text and `IssueMarker` (`validation/issue-marker.tsx`) for issue triangles.
  - `useEditorStore((s) => s.viewport.scale)` is exact, but re-renders the component on every zoom step. Use it for the few nodes whose size matters, such as handles.
  - `useRenderWindow().scale` changes only with the render window, but can be off from the current zoom by up to 1.5×. The grid's bubbles use it.
- **Selection:** spread `selectable(collection, id)` on a node, and the select tool picks it through Konva's hit graph. Set `listening={false}` on decoration such as labels. A shape that lies over others (zones over rooms) should hit only on its outline with a `hitFunc`, as `areas/areas-layer.tsx` does. Read `selection` from the editor store to highlight.
- **Colours:** every colour the canvas draws with is a token in `ui/theme/tokens.ts`, with a light and a dark value (ADR 0012); layers read the set for the theme in effect with `useCanvasColors()`, so a theme change re-renders them. A layer drawing thousands of nodes reads it once and passes it down (`OpeningShape`, `RoomShape`) rather than calling the hook per node. Feature `colors.ts` files map tokens to the feature's roles (`wallColors(c)`, `areaColors(c)`); `canvas/theme.ts` keeps the font and the non-colour suggestion style. A lint rule (`tooling/eslint/colors.js`) forbids colour literals in `features/`. The 2D canvas container is painted `canvas.background`. In dark mode the plan image is dimmed, never inverted: a `background.dim` rectangle over it at `1 - brightness`, with the brightness (default 60 %) a per-device setting in the background panel (`background/dimming-store.ts`).

### Panels and actions

A `Panel` shows in the side panel while `visible(editor, model)` holds. The side panel always lies over the canvas: a bottom sheet on phones and a floating card at the top right from `md` up, so the canvas and the 3D view never resize when a panel opens. Keep other controls over the canvas clear of the panel and the floating buttons above. An `Action` is a one-shot command with `run(ctx)` and an optional `enabled(editor, model)`, listed under "Mer". Both edit the model with `apply(edit)` like everything else.

Every panel renders one `PanelSection` (`ui/panel-section.tsx`, ADR 0012), a region named by its title:

- **Header row:** the kind's icon (the tool's icon where there is one), the title (the item's kind, such as "Vägg" or "Vägguttag", or the tool's "Nya väggar"), a one-line `summary` in muted tabular numbers built with `fields/summary.ts` (`joinSummary`, `metresText`, `centimetresText`, `sizeText`, `areaText`; e.g. `wallSummary` gives "2,60 m · 15 cm · 2,40 m hög"), and `actions`. A selection panel's actions are `SelectionActions` (`fields/panel-actions.tsx`): delete, which removes the panel's items with `deleteItems` (`canvas/commands.ts`, which the Delete key uses too; other selected items stay selected), and "Avmarkera", which clears the selection. A tool panel has no close button (the toolbar switches tools); it may put the tool's one existing destructive action (remove the grid, remove the plan image) in the header as a `DeleteButton`. On a phone the sheet opens at peek, which shows exactly the first panel's header row, so put everything a person needs without dragging the sheet up there. Panels are ordered by `order`: tool and selection panels below 95, notice and status panels (AI import, estimated scale, the review prompt) at 95 or more, so a selection's header is the one at peek; only the grid cell line comes later. The generic device panel leaves delete and deselect to a domain panel (power, furniture) that shows the same devices.
- **Hint:** at most one per panel, the `hint` prop, shown right under the header as a one-sentence `Hint` that can be dismissed for good. A tool's "how to use it" hint always goes there, in the tool's panel; a tool without a panel has none. Keyboard shortcuts for the same task go in its `keys`, shown after the sentence from `md` up; a key that changes what a switch does goes in the switch's `title`. Instructions for the current state (pick a target, the next measuring step), progress, validation issues, notices about the last tap and errors are not hints: show them in the body.
- **Fields:** 44 px tall, from `fields/`. `Field` puts a label over any control (up to two lines, with the full text as its `title`); `FieldGrid` puts related fields three (or two) to a row, inputs aligned at the bottom (a wall's length, thickness and height; an opening's width, height and sill). `DecimalField` covers numbers: it takes a decimal comma, shows its `unit` inside the box and has options for an `optional` empty value (its placeholder says what it falls back to with `fields.inherited`, such as "2,4 (våningens)") and a `mixed` placeholder. `TextField` (on `CommitInput`) covers names. `SelectField` is the one native select (16 px text on phones, so iOS does not zoom the page). `CheckboxField` is the one switch for session settings (snapping, "Lossa hörn"): a full-width row, label left, switch right. Number and text fields commit once, on Enter or blur, and only when the text changed. Buttons in a panel are `h-11`.

### Align

`align/` is the "Linjera våning" setup tool (M9d, ADR 0013): it sets this floor's `placement` against a reference floor of the same building (`alignStore`: the floor, the reference and the picks; never saved).

- **Underlay:** while the tool is active, the reference floor's walls (and its rooms as faint outlines) are drawn under this floor's walls in the `align.reference` token, placed in this floor's plan by `relativeFrame(reference.placement, this.placement)` as one group transform (`underlay.tsx`).
- **Pairs:** four taps, alternating between this floor and the underlay, each snapped to its own floor's wall ends (`picking.ts`); the numbered markers are handles. The panel shows the fit (`fitTwoPairs`) and applies it, with the optional rescale, as one edit (`apply.ts`).
- **Fine-tuning:** with no pick in progress, the underlay shows a move arrow centred on its wall bounds and a rotate knob `KNOB_PX` across it (a `resize` dot on a stalk, like the furniture and background knobs); both turn with the underlay and their touch areas never meet. Dragging previews this floor's placement in `alignStore.fineTune` and stores it with `setFloorFrame` on release (one undo step; Escape drops it). The underlay moves on screen, so the stored change is the inverse: moving it by `d` composes the placement with `translationFrame(−d)`, turning it by `θ` about its centre with `rotationAbout(centre, −θ)` (`fine-tune.ts`). A move snaps the nearest underlay wall end onto one of this floor's within `SNAP_PX` (marked with `SnapMarker`, label "Hörn"); a turn snaps to where an underlay wall is parallel to one of this floor's within 1° (both walls drawn in the snap colour, label "Parallell"), else to whole 0,1° steps from the drag's start. Alt or the snapping toggle frees both. `HandleLabel` shows the shift in centimetres or the angle in degrees.

## Input

| Input                                                              | Effect                                                                                                                                   |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Mouse wheel on Windows and Linux (notches)                         | Zoom at the pointer                                                                                                                      |
| Trackpad pinch, Ctrl/Cmd + wheel                                   | Zoom at the pointer                                                                                                                      |
| Trackpad two-finger scroll, mouse wheel on macOS, Shift + wheel    | Pan                                                                                                                                      |
| Middle-button drag, Space + drag, a drag no handle or tool takes   | Pan (with the select tool a mouse drag on no handle draws a box instead, a finger drag pans)                                             |
| Mouse drag on no handle with the select tool; with Shift, Ctrl/Cmd | Box select, replacing the selection; adding to it                                                                                        |
| Long press (finger) with the select tool                           | Toggle the item in the selection; on empty canvas, drag on to draw a box that adds                                                       |
| Two fingers                                                        | Pinch-zoom and pan                                                                                                                       |
| Escape                                                             | Cancel a drag, else see Tools above                                                                                                      |
| Delete, Backspace                                                  | Delete the selection                                                                                                                     |
| Ctrl/Cmd + Z, Ctrl/Cmd + Shift + Z, Ctrl + Y                       | Undo, redo                                                                                                                               |
| Drag on the selected wall, or the arrow outside either face        | Move the wall along its normal; joined walls follow (`walls/move-wall.ts`)                                                               |
| Mouse drag from a wall end of the selected wall, any mode          | Move that corner; every wall end there follows (`walls/corner.ts` `cornerAt`)                                                            |
| Ctrl/Cmd + drag a wall end (any mode), or with "Lossa hörn" on     | Move only the selected walls' ends; the rest of the corner stays joined (`walls/corner.ts` `detachedEnds`)                               |
| Drag the bar on a face of the selected wall (Tjocklek)             | Move that face only, changing the thickness; Shift at the start or "Symmetrisk tjocklek" moves both faces (`walls/thickness.ts`)         |
| Shift + drag the arrow outside a face (Flytta)                     | Change the thickness on both faces, as Shift on the bar                                                                                  |
| Drag an edge dot of the only selected door, window or passage      | Change its width from that side; the other edge stays (`openings/resize.ts`)                                                             |
| Ctrl/Cmd + C, Ctrl/Cmd + V                                         | Copy the selected devices; paste them at the mouse (`Action.modShortcut`), or start the paste tool when the mouse is not over the canvas |
| Single key                                                         | The tool or action with that `shortcut` (V select, F zoom to fit, O move wall)                                                           |

Browsers do not say whether a wheel event comes from a mouse or a trackpad, so the wheel rows follow a fixed rule (`canvas/wheel.ts`):

- Line or page deltas zoom.
- A vertical pixel delta that is a whole number of at least 50 device pixels (`deltaY × devicePixelRatio`) zooms. This makes a notch zoom at any browser zoom or display scaling.
- Everything else pans.

A mouse on macOS sends notches of about 4 px, which look like trackpad scrolling, so it pans there. Pinch or Cmd + wheel zooms on every platform.
