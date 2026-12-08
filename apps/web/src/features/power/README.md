# Power

The editor side of `@el-karta/plugin-power` (outlets incl. 3-phase, switches, wall, ceiling and emergency lights, junction boxes, fixed equipment, main and sub-panels; M5 adds breakers and connections). The generic devices layer (`features/devices/`) draws them as markers in 2D and 3D (`appearance.ts`) and moves the selected ones along walls and around rooms; this folder adds placing and the side panel.

- `power-groups.ts`: the type picker's groups (Uttag, Belysning, Brytare, Centraler, Övrigt). The tool's picker shows them as headings; a selected device's type can only change within its group and to types placed the same way (`typesPlacedOn(kind, current)`), so an outlet never becomes a main panel and a wall light never a ceiling light. Breakers are never offered: they are added in a panel (T3).
- `power-tool.ts`: the shared device tool with the power type chosen in the tool panel. Wall types attach to the nearest wall face within the snap reach, at the type's default height (`POWER_DEFAULT_HEIGHTS`); ceiling lights go in the room tapped. A tap that places nothing shows a notice in the tool panel.
- `power-panels.tsx`: the tool panel (type) and the panel of the selected power devices: type (only types placed the same way, so a device never changes wall for ceiling), name, outlet props (`count` as the number of sockets, `earthed`, `outdoor`), the switch `variant`, a 3-phase outlet's `rating` and `outdoor`, fixed equipment's `equipment` and `powerKw`, a panel's `slots`, `mainFuse` and `phases` (options and limits come from the plugin's `PowerProps` schemas), and for wall devices the height above the floor and the distance along the wall from its end `a`. Props are optional: "Okänt" removes one, so what nobody has seen stays unknown.
- `power-edits.ts`: `withPowerType` (drops props the new type lacks, adds the ports it needs and keeps the old ones, as connections may use them; a device still at the old type's default height takes the new one's), `withProp`, `withOffset` (clamped to the wall) and `withHeight`.

Type names are the shared `devices.types.power.<type>` keys; UI text is under `power.*`.

A device loses its `count` when it stops being an outlet, and the panel can set the count back to unknown.

## Panels and breakers (T3)

- `panel-view.tsx`: a selected panel gets a "Säkringar" section, the generic `features/containers/` `SlotContainer` with power's row text (`breakerLine`). Tapping a breaker swaps the section for `breaker-panel.tsx` in the same side panel (back button returns), so a phone's sheet needs no second panel. Breakers are not selected on the plan (container children have no marker); which one is open is `breaker-view-store.ts` (`openBreaker(panelId, breakerId)`), so the connect tool can return to it. Selecting anything without that panel closes it.
- `breaker-panel.tsx`: designation, slot (a select listing every position; an occupied one swaps via `moveBreaker`), `rating`, `poles`, `phase` (hidden at 3 poles, which clears it), `kind`, `circuit`, and the loads with floor and room. Props come from the `PowerProps.breaker` schema values; every one can be "Okänt".
- Adding (`addBreaker`) and renumbering (`renumberBreakers`) are one `applyEdit` each. Deleting a panel or a breaker asks first (`confirm-delete.tsx`) and is one edit (`removeDevice` takes children and connections along). The Delete key on a selected panel does not ask; it is one undo.

Deleting a panel from its side panel asks first and says how many breakers go with it. Deleting through a multi-selection or the Delete key goes through the generic `deleteSelected` and does not ask; it is still one edit, so undo brings the panel, its breakers and their connections back.

## Connecting (T4)

- `source-picker.tsx`: "Grupp" on selected loads, "Matas från" on selected sub-panels (main panels get none). It lists every breaker of the project grouped by panel (panel name · floor, in panel tree order, `source-options.ts`) plus "Ingen", and shows the shared source or "Olika". A sub-panel is never offered its own breakers or those of any panel it feeds (`panelsFedBy`), so no feeding loop can be chosen. A choice is one `setSource` edit; a cross-floor one lands in `crossFloorConnections`.
- `connect-tool.ts` and `connect-store.ts`: one tool for `{ source, kind }`, started from a breaker ("Lägg till enheter", `circuit`) or a switch ("Välj lampor", `control`), or from the toolbar ("Koppla"), where the first tap on a switch or junction box picks the source. Each tap on a device is one `toggleMember` edit: it joins the source, leaves it on a second tap, or moves here from another breaker (never two sources). Devices that cannot join do not change and a `CanvasNotice` says why (`power.connect.refusals.*`: no `power-in` or `control-in`, the source itself, a main panel, a panel fed from its own breaker or from a breaker below it). The source survives floor switches and is dropped when another tool takes over. "Klar" or Escape ends it and selects the source on its floor: a switch, or a breaker's panel with the breaker open.
- `connect-overlay.tsx`: while the tool is active, the source's members on this floor are ringed in `device.member` (`MEMBER_TONE`) and the source in the selection colour. Nothing is drawn between them: the route is unknown (principle 9).
- `connect-panels.tsx`: the tool's panel (source, count, the members on every floor, "Klar"), and "Styr" on a switch (with "Välj lampor") and "Styrs av" on a light. `device-list.tsx` lists connected devices with floor and room, also for a breaker's "Matar".

## Hierarchy tree (T5)

`panel-tree.tsx`, `panel-tree-store.ts`: "Centraler" in "Mer" (shortcut `c`) lists every panel as a tree from `panelTree(model)` (`panelRows` flattens it): main panels at the root, a sub-panel under the panel whose breaker feeds it ("Matas från C-F2"), unfed sub-panels under "Utan matning", each with floor and breaker count. Tapping a row closes the tree and calls `openFloor(floorId, [panel])`. The tree closes on any selection change. It is UI state only (never saved or undone).

## Validation in the editor

`plugin-power`'s `validatePower` runs through `features/floorplan/validation/project-issues.ts` (once per model, memoised, filtered by floor). Codes and rules are in `packages/plugin-power/README.md`; the selected device's panel lists its issues under "Att kontrollera".

## Known limits

- The Delete key and multi-selection delete do not ask (see above); one undo restores everything.
- Power issues are not tinted in the 3D view yet; they show in the issue lists and as 2D markers.
- Nothing is drawn between connected devices: there is no route (principle 9). Members are shown by highlighting while the connect tool runs; linked highlighting across views is M6.
- `editorStore.openFloor(floorId, selection)` ignores `selection` when `floorId` is already open, so a tree row on the open floor closes the tree but selects nothing.
- Breakers are not selected on the plan (they have no marker); they are opened from their panel's list.
