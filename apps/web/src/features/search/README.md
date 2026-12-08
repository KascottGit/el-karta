# Search

The "Sök" button in the editor's top bar, or `/` outside a text field, opens a dialog over the editor (`search-sheet.tsx`): one field, results as you type, grouped. A tap on a result closes it and shows the result (`pick-result.ts`): a device through `focusDevice` (a breaker opens in its panel), a room or zone selected on its floor, a grid location fitted in view.

- Results come from `SearchProvider`s that extensions register (`EditorExtension.search`). `entries(model, t)` are built once per model (`searchIndexFor`, memoised on the model object) and matched by `text`; `query(model, query, t)` makes results that depend on the query's shape, and is called per keystroke, so keep it cheap. One provider is one group; `order` sorts the groups.
- Matching (`match.ts`): lower-cased, diacritics kept (å ä ö are letters), every query token must prefix-match a token of the entry's text. At most 50 results are shown per group, with the full count.
- Core's providers (`core-providers.ts`): devices on the plan (label, type name, room; not breakers inside a panel), rooms, zones, and grid locations. A query such as `C4` (any case, spaces ignored) lists that location on every floor with a grid, then the devices whose nearest grid crossing it is (`cells.ts`, the same naming as `gridCell`). Power adds breakers (`features/power/search.ts`): designation, circuit label and panel. Panels are plan devices and come from the device provider.
- The shortcut is handled by the sheet, not registered as an action, so it cannot clash with tool and action shortcuts.
