# Lists

The circuit list (gruppförteckning) of one panel, opened from the panel's "Säkringar" section ("Gruppförteckning").

- `circuit-table.ts`: the list's columns and filters over `circuitRows(model, panelId)` from `@el-karta/plugin-power` (one row per slot, free ones included): `filterRows` (text on circuit label or room, phase on 1-pole breakers, kind, "Utan märkning", free slots shown only while no other filter is on), `rowCells` (the cells shown and exported) and the CSV (`papaparse`, semicolon-separated, UTF-8 BOM so Swedish Excel opens it, formulas escaped).
- `circuit-list-sheet.tsx`: the full-screen sheet (`ui/sheet-dialog.tsx`, shared with search). A row tap closes it and calls `focusDevice` on the breaker, so the plan opens on the panel's floor with the breaker open and its circuit highlighted; the focused circuit's row is marked. "Exportera CSV" downloads the filtered rows; "Skriv ut" calls `window.print()`, and the print CSS in `index.css` shows only the sheet's print area (A4, project, panel and date).
- `download-text.ts`: saves a string as a file.
