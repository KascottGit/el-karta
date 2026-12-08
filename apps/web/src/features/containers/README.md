# Containers

`SlotContainer` lists the positions of a device that holds others in numbered slots: a panel's breakers now, a rack's units in M14. A child's `ContainerPlacement.slot` is its 0-based position; the container's `ContainerTypeDef.slotCount(device, children)` says how many positions it shows.

- `slots.ts`: `slotRows(count, children)` gives one row per position in order, plus a row for any used position past `count` so nothing is hidden; `firstEmptySlot(rows, count)` is the lowest free position within `count`.
- `slot-container.tsx`: the list. The caller supplies the row content (`renderItem`), the empty row's text (`emptyLabel`), `onOpen` for a tap and `onAdd`; the add button is hidden when no position is free.

This folder must not import a domain (`@el-karta/plugin-*`, `features/power`, ...); `containers.test.ts` checks it. Domain actions (renumbering, moving) live in the domain's own panel next to the list.
