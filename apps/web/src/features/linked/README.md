# Linked highlighting

Selecting a device shows what it is joined to in every view: its upstream path, the rest of its circuit and its control links (switch ↔ lights). Core's `DomainPlugin.linked` says what is joined (`packages/core/src/plugin/linked.ts`, power's rules in `packages/plugin-power/src/linked.ts`); this folder holds the one focus every view reads.

- `linked-store.ts`: `focus`, the device being highlighted. A single selected device is the focus; an open container child (a breaker, `features/containers/open-child-store.ts`) takes over from its panel and hands back when closed. Any other selection clears it, except the empty selection of a floor switch, so a circuit can be followed onto another floor. UI state only, never saved or undone.
- `use-linked.ts`: `useLinked()` gives the focus's `LinkedSet` and `byFloor` (its devices per floor by role: `focus`, `path`, `circuit`, `control`), computed once per focus and model change and shared by every view. `linkedOf` is the pure version.
- `focus-device.ts`: `focusDevice(ctx, model, deviceId)` is how anything outside the plan (search, lists, the tree) shows a device: it opens the device's floor and selects it, or for a breaker selects its panel and opens the breaker.

Colours are the canvas tokens `link.path`, `link.circuit` and `link.control`. Nothing is drawn between linked devices: their cable routes are unknown (principle 9).
