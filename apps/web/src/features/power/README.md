# Power

The editor side of `@el-karta/plugin-power` (outlets incl. 3-phase, switches, wall, ceiling and emergency lights, junction boxes, fixed equipment, main and sub-panels; M5 adds breakers and connections). The generic devices layer (`features/devices/`) draws them as markers in 2D and 3D (`appearance.ts`) and moves the selected ones along walls and around rooms; this folder adds placing and the side panel.

- `power-groups.ts`: the type picker's groups (Uttag, Belysning, Brytare, Centraler, Övrigt). The tool's picker shows them as headings; a selected device's type can only change within its group and to types placed the same way (`typesPlacedOn(kind, current)`), so an outlet never becomes a main panel and a wall light never a ceiling light. Breakers are never offered: they are added in a panel (T3).
- `power-tool.ts`: the shared device tool with the power type chosen in the tool panel. Wall types attach to the nearest wall face within the snap reach, at the type's default height (`POWER_DEFAULT_HEIGHTS`); ceiling lights go in the room tapped. A tap that places nothing shows a notice in the tool panel.
- `power-panels.tsx`: the tool panel (type) and the panel of the selected power devices: type (only types placed the same way, so a device never changes wall for ceiling), name, outlet props (`count` as the number of sockets, `earthed`, `outdoor`), the switch `variant`, a 3-phase outlet's `rating` and `outdoor`, fixed equipment's `equipment` and `powerKw`, a panel's `slots`, `mainFuse` and `phases` (options and limits come from the plugin's `PowerProps` schemas), and for wall devices the height above the floor and the distance along the wall from its end `a`. Props are optional: "Okänt" removes one, so what nobody has seen stays unknown.
- `power-edits.ts`: `withPowerType` (drops props the new type lacks, adds the ports it needs and keeps the old ones, as connections may use them; a device still at the old type's default height takes the new one's), `withProp`, `withOffset` (clamped to the wall) and `withHeight`.

Type names are the shared `devices.types.power.<type>` keys; UI text is under `power.*`.

A device loses its `count` when it stops being an outlet, and the panel can set the count back to unknown.

## Panels and breakers (T3)

- `panel-view.tsx`: a selected panel gets a "Säkringar" section, the generic `features/containers/` `SlotContainer` with power's row text (`breakerLine`). Tapping a breaker swaps the section for `breaker-panel.tsx` in the same side panel (back button returns), so a phone's sheet needs no second panel. Breakers are not selected on the plan (container children have no marker); which one is open is local state of the panel view, keyed by panel.
- `breaker-panel.tsx`: designation, slot (a select listing every position; an occupied one swaps via `moveBreaker`), `rating`, `poles`, `phase` (hidden at 3 poles, which clears it), `kind`, `circuit`, and the loads with floor and room. Props come from the `PowerProps.breaker` schema values; every one can be "Okänt".
- Adding (`addBreaker`) and renumbering (`renumberBreakers`) are one `applyEdit` each. Deleting a panel or a breaker asks first (`confirm-delete.tsx`) and is one edit (`removeDevice` takes children and connections along). The Delete key on a selected panel does not ask; it is one undo.

Deleting a panel from its side panel asks first and says how many breakers go with it. Deleting through a multi-selection or the Delete key goes through the generic `deleteSelected` and does not ask; it is still one edit, so undo brings the panel, its breakers and their connections back.
