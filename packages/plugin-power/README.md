# plugin-power

`powerPlugin` (`src/index.ts`): panels, breakers and the loads they feed. Imports `@el-karta/core` only; the editor side is `apps/web/src/features/power/`.

## What it registers

- Device types (`types.ts`; props are the optional Zod schemas in `PowerProps`): `outlet`, `switch`, `wall_light`, `ceiling_light`, `outlet_3phase`, `emergency_light`, `junction_box`, `fixed_equipment`, `main_panel`, `sub_panel`, `breaker`. A breaker is placed only in a panel (`placement.kind: 'container'`, `slot` 0-based) and is never offered in the type picker.
- Ports: `power-in`, `power-out` (breaker, junction box), `control-in` (lights), `control-out` (switch).
- Connection kinds: `circuit` (`power-out` to a load's `power-in`), `feeder` (a breaker to a panel's `power-in`), `control` (`control-out` to `control-in`). `traceKinds` are `circuit`, `feeder` and `CONTAINS`; `control` is not traced.
- `containerTypes`: both panel types accept `breaker`; `panelSlotCount` is `props.slots`, else the highest used slot + 1, at least 12.
- `labelTemplates`: `{parent}-F{n}` names a breaker after its panel and position (`C-F3`).

## Queries (`queries.ts`, read-only, take a `Model`)

`sourcesOf`/`sourceOf` (what feeds a device), `loadsOf` (what a breaker or junction box feeds), `controls`/`controlledBy` (switch and light), `breakersOf` (by slot), `panelOf`, `panelSlots`, `firstFreeSlot`, `panelTree` (`roots`, `unfed`), `downstreamOf` (everything below a device, for loop checks), `isPanel`. Most return `Link { connection, device }`. Connections are read from the floors and from `project.data.crossFloorConnections`.

## Linked set and circuit list

- `linked.ts`: `powerLinked`, registered as the plugin's `linked` hook (core `DomainPlugin.linked`). For a load: `path` is everything upstream to the root, `circuit` everything its breaker feeds (through junction boxes), `control` its switches or lights not already on the circuit. A breaker's or panel's `circuit` is everything below it. Traces follow `POWER_TRACE_KINDS` (`circuit`, `feeder`, `contains`).
- `circuit-rows.ts`: `circuitRows(model, panelId)`, one `CircuitRow` per slot in order (free slots included; a slot taken twice gives two rows): breaker, schema-valid props, its loads through junction boxes (a fed panel is one load), and the rooms and floors they are in.

## Edits (`edits.ts`, return core `Edit`s for `applyEdit`)

Each takes a `newId` for what it adds. `setSource(deviceIds, sourceId | null, newId)` replaces the incoming `circuit`/`feeder` of each device (a `feeder` for a panel, else a `circuit`); `toggleMember(sourceId, deviceId, 'circuit' | 'control', newId)` joins, leaves or moves a device; `addBreaker`, `moveBreaker` (swaps with an occupied slot) and `renumberBreakers`. Connections go through `addConnection`, so cross-floor ones land in the project.

## Validation (`validatePower`, one pass; each code maps to `issues.<code>` in `sv.json`)

| Code                         | Severity | When                                                                                                     |
| ---------------------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| `power.unassigned`           | warning  | a load (anything with `power-in` except panels) has no incoming `circuit`                                |
| `power.multiple-sources`     | error    | a `power-in` has more than one incoming `circuit`/`feeder`                                               |
| `power.panel-no-feeder`      | warning  | a `sub_panel` has no incoming `feeder`                                                                   |
| `power.light-no-switch`      | info     | a wall or ceiling light has no incoming `control` (emergency lights are exempt)                          |
| `power.breaker-not-in-panel` | error    | a breaker is not placed in a panel                                                                       |
| `power.phase-imbalance`      | warning  | on a panel: its 1-pole breakers with known `rating` and `phase` differ by more than 16 A and 30 % of max |

Two breakers in one slot is core's `placement.slot-taken`. A main panel is fed from outside the model and never needs a source.

## CSV import of a circuit list (`circuit-import.ts`)

Pure, string-based: the web app parses the file (Papa Parse, UTF-8 or Windows-1252) into `string[][]` and this module reads it, so the plugin needs no CSV library.

- `matchHeaders` / `defaultMapping`: header cell to `CircuitField` (`designation`, `panel`, `rating`, `phase`, `kind`, `circuit`) by the Swedish and English names in `CSV_HEADERS`. A field belongs to its first column. "Säkring" is a weak name: the designation if nothing else is, otherwise the rating. A first row with no known name is data; its columns then follow `POSITIONAL_FIELDS`, the order of the M6 export.
- `parseCircuitRow` / `parseCircuitRows`: designation to slot from its last number (`C-F3` is slot 2); rating from the first number, kept only if in `BREAKER_RATINGS`; `L1`-`L3` to `phase`, `3`, `3-fas`, `3P`, `400V` to `poles: 3` (a phase never sets `poles`); `MCB`, `RCD`/`JFB`, `RCBO`; `C16`/`B10` give kind `MCB` (and the rating when there is no rating column). An unreadable value stays unknown and is listed in `warnings`. Free slots of our own export (no values, circuit "Ledig") and blank rows are left out.
- `panelValues`, `defaultPanelValue`, `rowsOfPanel`: the file's panel column; the default is the value equal to the target panel's label, else the first.
- `planCircuitImport(model, panelId, rows)`: slot, existing breaker (updated) and final label per row; a row without a usable slot, or repeating one, takes the next free slot. `importCircuitList(panelId, rows, newId)` is one edit: updated breakers get the imported props (replaced) and the designation as label, and keep their connections; new ones are built by `newBreaker` (shared with `addBreaker`, so a row without a designation is named `{parent}-F{n}`); a panel with `props.slots` grows to the highest slot. Provenance is `{ status: 'manual', source: 'csv' }`.
