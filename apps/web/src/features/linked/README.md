# Linked highlighting

Selecting a device shows what it is joined to in every view: its upstream path, the rest of its circuit and its control links (switch ↔ lights). Core's `DomainPlugin.linked` says what is joined (`packages/core/src/plugin/linked.ts`, power's rules in `packages/plugin-power/src/linked.ts`); this folder holds the one focus every view reads.

- `linked-store.ts`: `focus`, the device being highlighted. A single selected device is the focus; an open container child (a breaker, `features/containers/open-child-store.ts`) takes over from its panel and hands back when closed. Any other selection clears it, except the empty selection of a floor switch, so a circuit can be followed onto another floor. UI state only, never saved or undone.
- `use-linked.ts`: `useLinked()` gives the focus's `LinkedSet` and `byFloor` (its devices per floor by role: `focus`, `path`, `circuit`, `control`), computed once per focus and model change and shared by every view. `linkedOf` is the pure version.
- `focus-device.ts`: `focusDevice(ctx, model, deviceId)` is how anything outside the plan (search, lists, the tree) shows a device: it opens the device's floor and selects it, or for a breaker selects its panel and opens the breaker.

Colours are the canvas tokens `link.path`, `link.circuit` and `link.control`. Nothing is drawn between linked devices: their cable routes are unknown (principle 9).

Views built on it:

- `linked-layer.tsx` (extension `linked`, registered in `features/floorplan/extensions.ts`): rings the set's devices on the open floor with `DeviceRings`, at their resolved marker positions; hidden while the connect tool is active, whose own rings show its members.
- `floors-chip.tsx`: a float (`EditorExtension.floats`) over the canvas's top left with one pill per other floor holding ringed set members ("4 på Plan 2", breakers not counted); a tap opens that floor with the focus kept. `otherFloorCounts` is the pure part. Hidden while the connect tool is active.
- `link-mark.tsx` and `use-link-roles.ts`: the accent bar that panel view, panel tree and the breaker panel's load list put on rows of the set. Rows keep a transparent bar otherwise, so nothing shifts. A breaker panel's load list marks only the focus.
- `currentLinked()` in `use-linked.ts` is the cached set (per focus, model and graph) that `useLinked()` and non-React code share, so it is computed once.
