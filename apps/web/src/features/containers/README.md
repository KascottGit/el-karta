# Containers

`SlotContainer` lists the positions of a device that holds others in numbered slots: a panel's breakers now, a rack's units in M14. A child's `ContainerPlacement.slot` is its 0-based position; the container's `ContainerTypeDef.slotCount(device, children)` says how many positions it shows.

- `slots.ts`: `slotRows(count, children)` gives one row per position in order, plus a row for any used position past `count` so nothing is hidden; `firstEmptySlot(rows, count)` is the lowest free position within `count`.
- `slot-container.tsx`: the list. The caller supplies the row content (`renderItem`), the empty row's text (`emptyLabel`), `onOpen` for a tap and `onAdd`; the add button is hidden when no position is free.
- `open-child-store.ts`: which child the selected container’s side panel shows instead of its list (`openChild(containerId, childId)`, `closeChild`). UI state only; selecting anything without that container closes it. The connect tool, search and the linked focus open a breaker through it.

This folder must not import a domain (`@el-karta/plugin-*`, `features/power`, ...); `containers.test.ts` checks it. Domain actions (renumbering, moving) live in the domain's own panel next to the list.

Used by `features/power/panel-view.tsx` (a panel's breakers, power's `breakerLine` as row text); a rack's units in M14 are the second user. The slot count comes from the domain: for power `panelSlotCount` in `packages/plugin-power/src/containers.ts` (`props.slots`, else the highest used slot + 1, at least 12). Children are placed with `ContainerPlacement { kind: 'container', parentId, slot }`; two in one slot is core's `placement.slot-taken`.
