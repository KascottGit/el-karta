# M9e – Mobile-first UI redo, dark mode and better gizmos

Status: **implemented**; results below. Milestone branch: `claude/amazing-cannon-fru3y9` (this session's branch; task branches `m9e/t<k>-<slug>` merge into it).

From PLAN.md: the app is clunky on a phone, and one bug makes editing there almost impossible. No data-model changes.

- **Bug: the editor header grows and moves the canvas.** One fixed header height at every width and state; the save status is a fixed-size icon; longer messages open as a toast or sheet over the canvas. An e2e test on a phone viewport asserts the canvas's bounding box stays the same through unsaved → saving → saved → failed.
- **Dark mode.** System / light / dark (default system), stored on the device, toggle in the app menu. Canvas and 3D colours move into one theme-token module with a light and a dark value per token, switched without a reload. Meanings (selection, snap, issues, suggestions, route certainty) stay distinguishable in both. Plan images are dimmed in dark mode, not inverted.
- **A cleaner, mobile-first UI.** One compact top bar; grouped tools in a bottom toolbar; panels in a bottom sheet with snap points on phones (overlay panel on desktop); large floating buttons for frequent actions; 44 px targets; safe areas and keyboard; list pages in the same style; one way to show hints.
- **Better gizmos and handles, in 2D and 3D.** One visual language per action, constant screen size, generous hit areas, always on top, only the current action's handles, clear states, live measurement while dragging, snap feedback. On the existing handle, drag and preview code.
- **Process.** Mockups approved by the person first; an ADR for tokens, layout rules and the sheet/toolbar components; the "viewport holds still" and theme-token rules in `AGENTS.md`.

**Done when:** on an iPhone, changing a wall then waiting for the save never moves or resizes the canvas (covered by the e2e test); the theme can be switched between light, dark and system and is remembered, with the 2D canvas, 3D view and every panel readable in both; a person can trace a room, add a door and place an outlet on a phone one-handed without zooming the page or hunting for a control; and a wall's thickness and a window's width can be changed with the gizmos on a phone, in 2D and 3D, on the first try.

## Where we start (survey)

- `app/layout.tsx`: an app header (name, "Projekt", e-mail, sign-out) above every page, a footer with the safety note (hidden on phones in the editor).
- `floorplan/floor-editor.tsx`: a second header with `flex-wrap` (back link, floor name, floor switcher, view switch, `SaveStatus`). `SaveStatus` changes text length per state, adds a Retry button, a conflict list and a full-width hint when saving fails, so the header wraps to more lines and the canvas below moves. This is the bug.
- `canvas/editor-workspace.tsx`: a horizontally scrolling `Toolbar` row (every registered tool, then every action, as icon buttons with no labels) above the canvas; `SidePanel` is a fixed 55 % max-height bottom sheet on phones and a floating card on desktop (M9b).
- Colours: shadcn CSS variables with a `.dark` block that is never switched on. Konva and three.js colours are hex literals in `canvas/theme.ts`, feature `colors.ts` files, `devices/marker-style.ts`, `devices/appearance.ts`, `view3d/materials.ts`, `view3d/scene.tsx` and a few layers. The 2D canvas container is hard-coded `bg-white`.
- `ui/` has only `button`, `card`, `input`, `label` (radix-ui is installed; popovers are used straight from it).
- Gizmos: 2D handles per feature (`walls/face-handles.ts`, corner, opening, area, device handles), 3D handles in `view3d/gizmos/` (arrows, spheres, cubes, plates; one selection colour). No measurement in 3D, all of a wall's handles at once.

## Design decisions for this milestone (approve with the plan)

1. **The viewport holds still.** The editor is a fixed grid on phones: top bar (48 px + safe-area top), canvas (fills), bottom toolbar (56 px + safe-area bottom). Nothing in the bar changes its height: every slot has a fixed size and text truncates. Status, errors, conflicts and hints are drawn _over_ the canvas (toast, popover, sheet), never in the flow. The app-level header and footer are not shown on editor routes at any width (`fullBleed`); their content moves into the editor's menu. A shared e2e helper `expectStableViewport(page, action)` measures the canvas and 3D container before and after and is used by T1 and every later task that adds UI around the canvas.
2. **Save status = one icon button.** A 40 px icon (saved ✓, unsaved cloud, saving spinner, failed red cloud, conflict amber) with an `aria-label` and `role="status"` text for screen readers. Tapping it opens a popover with the full text, Retry and the conflict list. A save failure or a new conflict also shows a toast once (with Retry). The project page uses the same component.
3. **Toasts: `sonner` via the shadcn `sonner` component** (the shadcn default; small, maintained). Toasts sit above the bottom toolbar and the safe area, never over the top bar. _New dependency: approved._
4. **Bottom sheet with snap points, written here** (`ui/sheet.tsx`, `ui/sheet-snap.ts`), non-modal, peek / half / full, used for the selection and tool panels on phones. The canvas stays interactive above it, and opening it never resizes the canvas (it overlays). Desktop keeps the M9b floating panel. T0 found vaul unmaintained (no release since December 2024) and react-modal-sheet needing `motion` and the whole screen, so we took the approved fallback; ADR 0012 records why.
5. **Theme: a small store, no library.** `ui/theme/`: `theme-store.ts` (zustand, `persist` to `localStorage`, `'system' | 'light' | 'dark'`), resolves `system` with `matchMedia('(prefers-color-scheme: dark)')` and toggles `.dark` on `<html>` before first paint (an inline snippet in `index.html` avoids a white flash). The `<meta name="theme-color">` follows, so the iPhone status bar matches.
6. **One token module for canvas and 3D colours.** `ui/theme/tokens.ts` defines every non-CSS colour once as `{ light, dark }` by meaning (`selected`, `selectedFill`, `snap`, `label`, `issue.error`, `suggestion.high`, `handle.move`, `wall.fill`, `room.fill(type)`, `scene.background`, …). `useCanvasColors()` returns the resolved set for the current theme; Konva layers read it (so a theme change re-renders them), three.js materials are updated in place on theme change (no rebuild of the merged meshes). Feature `colors.ts` files stay where they are but export token names instead of hex. A unit test checks contrast of each foreground token against the canvas background in both themes (WCAG 3:1 for graphics) and that the suggestion and certainty styles stay distinguishable. A lint rule (`no-restricted-syntax` on hex literals in `features/**` outside `colors.ts`/`tokens.ts`) keeps new hex values out.
7. **Dark plan images are dimmed.** The background layer draws the plan at a per-theme dimming (default 60 % brightness in dark, adjustable in the background panel, stored per device, not in the model). Not inverted, so red/blue markings keep their meaning.
8. **Tools get a `group`.** `Tool` gets `group: 'draw' | 'openings' | 'areas' | 'devices' | 'capture' | 'setup'` and an optional `primary: true`. The bottom toolbar shows one button per group (icon + short label, the group's last used tool); tapping it uses that tool, tapping again (or long-press) opens the group's tools in a small popover. Select is a fixed first button. Actions (undo/redo, zoom to fit, AI import…) leave the toolbar: undo/redo and fit become floating buttons in the canvas corner; the rest go in the "more" menu. Plugins still only register; core extension code changes once (here).
9. **Panels follow one layout.** Every registered panel renders inside a shared `PanelSection` (title, item kind icon, a header row of actions such as delete/close, then fields). Hints are one shared `Hint` component: one line under the toolbar group or in the panel header, dismissable, remembered per device. Long help paragraphs go away. On phones a selection opens the sheet at peek (title + main actions), drag up for fields.
10. **Gizmo visual language (2D and 3D), from `ui/theme/handles.ts`.** One spec per action, used by Konva and three.js alike:
    - move a wall along its normal: one single arrow per face, pointing away from the wall (`<-|->`, not `<->|<->`); dragging either moves the wall either way. Other axis moves (an opening sliding along its wall) keep a double arrow. `handle.move` colour (blue);
    - resize an edge / end: round dot (2D) / sphere (3D), `handle.resize` (white fill, blue outline);
    - thickness: flat bar on the face, `handle.thickness` (amber);
    - height / sill: small up-arrow tab, `handle.height` (green);
    - detach: dot with a gap ring, shown only in detach mode.
      All handles: constant screen size (min 28 px drawn, 44 px hit area on touch), always on top, a white halo so they read on any plan and in both themes, a pressed state (scale 1.15, filled), and the others fade while one is dragged. A live measurement label next to the dragged handle in 2D and 3D (3D via drei `Html`, same `ScreenLabel` style). Snap feedback: the snap target is highlighted in `snap` colour and a short label says what it snapped to ("Vägg", "Hörn", "Mitt").
11. **Fewer handles at once.** A selected wall shows a small segmented switch in its panel header (and as a floating chip above the wall on phones): **Flytta / Tjocklek / Hörn**, default Flytta. Only that mode's handles are drawn, which removes the overlap between arrows, plates and corner spheres on short walls. Desktop modifiers (Shift, Ctrl/Cmd, Alt) keep working in every mode. Openings keep all their handles (they don't overlap) but get the new shapes.
12. **Design tokens and layout in an ADR (0012), rules in `AGENTS.md`:** the fixed editor grid, "status over the canvas, never in the flow", no hex outside token files, the gizmo spec as the only source of handle look.

**Answers at approval:** the wall's move gizmos are single arrows pointing out from each face (decision 10); `sonner` and `vaul` are approved; the header bug stays in M9e (no separate PR). Decisions 10–11 are otherwise still a first guess: T5 starts with a short gizmo review with the person on the phone.

## Shared building blocks

| Building block                                                                                                                                         | Location                                 | Exists? | Used by    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ------- | ---------- |
| Theme store, `.dark` switch, `theme-color` meta (5)                                                                                                    | `apps/web/src/ui/theme/theme-store.ts`   | new     | T1, T2     |
| Canvas/3D colour tokens + `useCanvasColors()` (6)                                                                                                      | `apps/web/src/ui/theme/tokens.ts`        | new     | T2, T3, T5 |
| Handle spec (10)                                                                                                                                       | `apps/web/src/ui/theme/handles.ts`       | new     | T5         |
| `BottomSheet`, `Toaster` (sonner), `dropdown-menu`, `popover`, `tooltip`, `SegmentedControl` (hand-written shadcn style; the registry is blocked here) | `apps/web/src/ui/`                       | new     | T1, T3, T4 |
| `PanelSection`, `Hint`, `IconButton` (44 px), `FloatingButtons`                                                                                        | `apps/web/src/ui/`                       | new     | T3, T4, T6 |
| `Tool.group` / `primary` in the extension interface (8)                                                                                                | `features/floorplan/canvas/extension.ts` | change  | T3         |
| `expectStableViewport` e2e helper (1)                                                                                                                  | `apps/web/e2e/layout.ts`                 | new     | T1, T3, T6 |
| i18n sections `theme`, `menu`, `toolGroups`                                                                                                            | `apps/web/src/i18n/sv.json`              | new     | all        |
| Hex-literal lint rule (6)                                                                                                                              | `eslint.config.js`                       | new     | T2 on      |

## Tasks

Common acceptance for every task:

- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has unit tests.
- UI text is Swedish via i18n keys.
- UI works with touch on a 390×844 viewport, with an e2e test, in light and dark.
- No change moves or resizes the canvas while editing (`expectStableViewport` where UI sits around the canvas).
- The implementer's pre-finish checklist (`.claude/agents/implementer.md`) is done.

### T0 – Setup (orchestrator) — done

Done: `sonner` added; theme store, pre-paint snippet and `ThemeProvider`; `ui/theme/tokens.ts` (light = today's colours) with contrast tests; `ui/theme/handles.ts`; `BottomSheet` with tested snapping; popover, dropdown menu, tooltip, segmented control, toaster; `PanelSection`, `Hint`, `IconButton`, `FloatingButtons`; `Tool.group` (`TOOL_GROUPS`) on every tool; `expectStableViewport`; i18n sections `theme`, `menu`, `sheet`, `hint`, `canvas.toolGroups`, `walls.handleMode`; ADR 0012; `AGENTS.md` UI and colour rules.

- Mockups approved (https://claude.ai/artifact/GZ6pVCHZRmTLFABWn2kE5A, approved with single move arrows). Dependencies; vaul check (decision 4).
- Theme store, the pre-paint snippet, token module skeleton (names and both values, not yet used by features), handle spec, the shadcn components, `PanelSection`/`Hint`/`IconButton`/`FloatingButtons`, `Tool.group` with every existing tool assigned, `expectStableViewport`, i18n sections, ADR 0012 draft, the `AGENTS.md` rules. The lint rule lands in T2 when the last hex is gone.

### T1 – Header bug and editor top bar — done

Done (review fixes included): `EditorTopBar` (fixed 48 px + safe area) in every editor state, including loading, not found and blocked; save status icon with popover and one-time toasts (`toastsFor`); `EditorMenu` with theme, projects, account, sign-out and safety note; `ThemeRadioGroup` in `ui/theme`; shared `useSignOut`; `--toast-offset` via `useToastOffset`; dev-only `?save=memory` on the synthetic route. Also touched, as needed: `synthetic-page.tsx`, `app/providers.tsx`, `ui/icon-button.tsx`, `ui/sonner.tsx`, the floorplan README and the e2e specs that used the old header. e2e `layout.spec.ts` 9/9 and the other synthetic-route specs pass; the sign-in specs (ai-import, background, facit-export, photos, projects, tracing) were updated but not run here (no Docker daemon).

- **Depends on:** T0
- **Touches:** `app/layout.tsx`, `app/route-handle.ts`, `features/floorplan/floor-editor.tsx`, `features/floorplan/save/save-status.tsx`, `features/projects/floor-switcher.tsx`, new `features/floorplan/editor-menu.tsx`, `features/projects/project-page.tsx` (save status only), `i18n/sv.json`, `apps/web/e2e/editor*.ts`, new `apps/web/e2e/layout.spec.ts`
- **Read:** decisions 1, 2, 3, 5; ADR 0012 draft
- **Goal:** fixed-height editor top bar (back, floor name + switcher, 2D/3D/split switch, save icon, menu); save status as decision 2 with toasts; the editor menu (theme toggle, account, sign out, safety note, project link); app header and footer hidden on editor routes.
- **Acceptance:** e2e on 390×844 and 1280×800: canvas and 3D bounding boxes identical across unsaved → saving → saved → failed (stub the repository to fail) → retry, and with a conflict; the header is 48 px in every state; the theme toggle switches and survives a reload; the safety note is reachable from the editor on a phone.
- **Out of scope:** toolbar, panels, canvas colours.

### T2 – Dark mode for the canvas and 3D — done

Done (review fixes included): every 2D and 3D colour from `ui/theme/tokens.ts` (light = the old literals; new tokens `canvas.devHandle`, `background.measure`/`measureEnd`/`dim`, shared `HIT_FILL` and `withAlpha`); devices and 3D geometry carry token names (`DeviceTone`, `DeviceTint`), so cached meshes are theme-independent and a switch repaints materials and instance colours in place (`builds()` unchanged, about 2–9 ms on the large project); plan dimming in dark mode (default 60 %, slider, per device, drawn `source-atop` so opacity and brightness stay independent); `--warning` CSS colour for DOM warnings; lint rule `tooling/eslint/colors.js` (no colour literals or `[#hex]` classes in `features/`). Known: four legacy light colours (ceiling light, warning, zone outline, grid line) are below 3:1 and listed as exceptions in `tokens.test.ts`; dimming on a real plan image is unit-tested only (no image in the synthetic projects). 1184 unit tests, 3D perf and 61 synthetic e2e pass.

- **Depends on:** T0 (T1 for the toggle in e2e; can use the store directly)
- **Touches:** `features/floorplan/canvas/theme.ts`, every feature `colors.ts`, `features/devices/{marker-style,appearance}.ts`, the Konva layers that hold hex values, `features/floorplan/canvas/editor-workspace.tsx` (`bg-white` only), `features/floorplan/background/{background-layer,background-panel}.tsx`, `features/view3d/{materials,scene}.ts(x)`, `ui/theme/tokens.ts` (values only), `eslint.config.js` (the rule), tests, e2e
- **Read:** decisions 6, 7; `view3d/README.md` (materials, merged meshes)
- **Goal:** every canvas and 3D colour from tokens; theme switch without reload; plan dimming; contrast test; lint rule on.
- **Acceptance:** unit tests for token resolution and contrast; switching theme re-colours the 2D canvas and 3D view without rebuilding 3D geometry (assert `builds()` unchanged); screenshot e2e of the editor in both themes (stored as artifacts, not pixel-diffed); `pnpm perf` and the 3D perf tests within budget.
- **Out of scope:** handle shapes (T5).

### T3 – Editor layout on phones: bottom toolbar, sheet, floating buttons — done

Done (review fixes included): bottom toolbar on phones (Välj, Väggar, Öppningar, Rum, Enheter, Mer; last used tool per group, second tap or long press lists the group; `Tool.primary`); desktop toolbar grouped with separators plus Mer; floating undo/redo/fit (`FLOATING_ACTIONS`); panels in `BottomSheet` on phones, back to peek only when the selection or panels change; `full` leaves 112 px so undo/redo stay visible; only keyboard-raising fields open it to full; `--toast-offset` above the toolbar; `interactive-widget=resizes-visual`; shared `useIsDesktop`, `useLongPress`, e2e `selectTool`/`runAction`/`clearOfOverlays`/`view3dBox`. The 3D e2e failures were test-only (canvas read at its default 300×150 before three.js sized it; a finger drag lifted mid-move made Chrome drop the next tap's click, also seen once on the base branch). 1195 unit tests and all synthetic e2e pass.

- **Depends on:** T1
- **Touches:** `features/floorplan/canvas/{editor-workspace,toolbar,side-panel,extension,base-extension}.ts(x)`, every feature `extension.ts` (only `group`/`primary`), `features/view3d/view3d-controls.tsx` (placement only), `ui/` (the shared components), `i18n/sv.json`, e2e helpers that find toolbar buttons (`apps/web/e2e/editor.ts`)
- **Read:** decisions 1, 4, 8, 9; `features/floorplan/README.md` (extensions)
- **Goal:** the grid from decision 1; grouped bottom toolbar with "more"; the sheet with peek/half/full on phones, floating panel on desktop; floating undo/redo/fit; safe areas; the on-screen keyboard doesn't push the canvas (sheet goes full while a field is focused).
- **Acceptance:** e2e (390×844 touch): every tool reachable in ≤ 2 taps; selecting a wall opens the sheet at peek and the wall stays visible above it; dragging the sheet never resizes the canvas (`expectStableViewport`); existing e2e suites pass with the updated helpers. Desktop layout unchanged except the toolbar.
- **Out of scope:** panel contents (T6).

### T6 – Panel contents and hints — done

Done (review fixes included): all 15 panels on `PanelSection` (icon, title, summary, header delete/Avmarkera); shared `Field`, `FieldGrid`, `SelectField`, `TextField`, switch-row `CheckboxField`, `DecimalField` with the unit inside; one `deleteItems` in `canvas/commands.ts` used by panels and the toolbar; notice/status panels ordered ≥ 95 so the selected item's header is at peek; one-line hints via `PanelSection`'s `hint` (desktop keys as an `md:` suffix or a `title` on the matching switch); `fields.inherited` placeholder for wall and ceiling heights. 1204 unit tests and all synthetic e2e pass; `photos.spec` (region names changed) needs a run on the full stack.

- **Depends on:** T3
- **Touches:** every `*-panel(s).tsx` in `features/**`, `ui/panel-section.tsx`, `ui/hint.tsx`, `i18n/sv.json` (hint texts shortened)
- **Read:** decision 9
- **Goal:** every panel on `PanelSection`, actions in the header, compact fields, one-line hints via `Hint`.
- **Acceptance:** e2e: a room traced, a door added and an outlet placed on 390×844 touch with no page zoom and no horizontal scroll; every panel readable in both themes.

### T4 – List pages and sign-in — done

Done (review fixes included): one `AppMenu` (`app/app-menu.tsx`) in the editor and a 48 px app header on every other page, no footer (safety note in the menu, and under the sign-in card); project cards with kind icons and an inline "Nytt projekt" form; floors grouped by building, the row opens the floor, rename/move/delete in a row menu with reasons for disabled items; share in a header popover; sign-in, unsaved-project notice and 404 on `PageNotice`; focus returned after rename, delete and closing forms (`useReturnFocus`). `e2e/mock-supabase.ts` + `pages.spec.ts` run the pages without the local stack (UI only; unmocked calls answer 501). **Not run here:** the local-stack specs (projects, tracing, ai-import, background, photos, facit-export); run `pnpm test:e2e` with the stack before the PR. Follow-ups: move `Field`/`inputClass`/`SelectField` to `ui/`, a shared `IconTile`; "last changed" on cards needs `updated_at` from `listProjects`.

- **Depends on:** T1
- **Touches:** `features/projects/{project-list-page,project-page,floor-manager,inline-rename,unsaved-project-notice}.tsx`, `features/auth/**` (UI only), `app/layout.tsx` (non-editor header), `i18n/sv.json`, `apps/web/e2e/projects.spec.ts`
- **Read:** decisions 3, 9, 12
- **Goal:** project list as cards with kind and a clear "Nytt projekt"; project page with floors as a list grouped by building, primary "Öppna" action; empty states; sign-in page in the same style; app header with the same menu as the editor.
- **Acceptance:** e2e on 390×844: create a project, add a floor, open it, in ≤ 5 taps; both themes.

### T5 – Gizmos and handles — done

Gizmo review with the person (2026-12-07): decisions 10 and 11 approved as written (single move arrows per face, shapes and colours per action, halo, 44 px hit areas, pressed/fade states, live measurement in 2D and 3D, snap label, wall modes Flytta / Tjocklek / Hörn).

Deviations from decisions 10–11: no floating mode chip over the canvas (there is no extension point for HTML over the 2D canvas); the mode switch is icon-only in the sheet's header row on phones and labelled below the header on desktop; the 3D height tab belongs to Flytta; 3D handles of a small or far item are spread apart in screen pixels (`GizmoHandle.spread`), like the 2D layout.

Done (review fixes included): one look per handle action (`ui/theme/handles.ts`) drawn by `HandleGlyph` in 2D and `handle-meshes.ts` in 3D, with halo, constant screen size, 44 px touch areas pushed apart by the layout functions (`touchGap`; a 1 m wall at default zoom in every mode, and area midpoints shown only where they clear the corner dots), pressed/faded states, and the measurement plus snap label beside a dragged handle in 2D (`HandleLabel`, any dragged wall end included) and 3D (drei `Html`); wall handle modes in `wallsStore.mode`, with desktop modifiers in every mode (a mouse press or Ctrl/Cmd near a wall end drags it, Shift on a move arrow changes the thickness symmetrically; `wallPressAction`). Drag maths, snapping and previews unchanged. Not done: Ctrl/Cmd and Shift on 3D move arrows still follow the 3D mode (the 3D gizmo has no body press).

- **Depends on:** T2, T3 (and the review with you)
- **Touches:** `ui/theme/handles.ts`, `features/floorplan/walls/{face-handles,walls-overlay,corner-handle,wall-panels}.ts(x)`, `features/floorplan/openings/openings-overlay.tsx`, `features/floorplan/areas/area-overlays.tsx`, `features/devices/device-move-handles.tsx`, `features/floorplan/canvas/screen-label.tsx`, `features/view3d/gizmos/**`, `features/floorplan/walls/walls-store.ts` (mode), tests, `apps/web/e2e/{walls*,view3d-gizmos,openings}.spec.ts`, READMEs
- **Read:** decisions 10, 11; ADR 0009; `view3d/README.md` (gizmos); `features/floorplan/README.md` (handles)
- **Goal:** the handle spec applied in 2D and 3D, wall handle modes, live measurement in 3D, snap feedback labels, pressed/fade states, touch hit areas. Drag maths, snapping and preview code unchanged.
- **Acceptance:** e2e on 390×844 touch, 2D and 3D: change a wall's thickness and a window's width with one drag each, starting from a handle position read from the dev hook; on a 1 m wall at default zoom no two handles' hit areas overlap in any mode (unit test on the handle positions); the measurement label shows while dragging in 3D; existing gizmo tests pass.

## Order and parallelism

One agent at a time (ADR 0005). Order: **T0 → T1 → T2 → T3 → T6 → T4 → T5.** T1 first because it is the bug; T5 last so it builds on the tokens and the new layout, and after the gizmo review with you.

## Results

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (1264 tests) and `pnpm build` pass. No schema, database, repository or auth change, so the Supabase suites were not needed.
- e2e on the local stack (the full `playwright.config.ts`, with the container's own Chromium): 89 of 92 pass, including every spec that signs in and was not run during the tasks (`projects`, `tracing`, `background`, `facit-export`, `pages`, and `photos` apart from the one below). The 3 that fail (`ai-import` on a phone, twice, and the photo analysis in `photos`) fail here because the local `ai-pass` function cannot start: its Deno runtime inside Docker cannot fetch `@anthropic-ai/sdk` through this environment's TLS proxy. CI runs them with the stack and the fake provider.
- "Viewport holds still" is asserted by `expectStableViewport` in `layout.spec.ts` (unsaved → saving → saved → failed on a phone) and in the phone-layout and panel specs.
- Still to check by hand on an iPhone (the "done when"): tracing a room, adding a door and placing an outlet one-handed, and changing a wall's thickness and a window's width with the gizmos in 2D and 3D on the first try.

## Follow-ups (known, not in this milestone)

- Ctrl/Cmd and Shift on the 3D move arrows still follow the 3D wall mode (the 3D gizmo has no body press).
- Four legacy light colours (ceiling light, warning, zone outline, grid line) are below 3:1; listed as exceptions in `tokens.test.ts`.
- Move `Field`, `inputClass` and `SelectField` to `ui/`; a shared `IconTile`.
- "Last changed" on project cards needs `updated_at` from `listProjects`.
- Plan dimming in dark mode is unit-tested only (no plan image in the synthetic projects).
