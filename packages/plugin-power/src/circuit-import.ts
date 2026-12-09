import {
  addDevice,
  combine,
  EditError,
  findDevice,
  updateDevice,
  type Edit,
  type Id,
  type Model,
  type Provenance,
} from '@el-karta/core';
import { breakerLabel, newBreaker, type NewId } from './edits.ts';
import { isPanel, panelSlots } from './queries.ts';
import { BREAKER_RATINGS, PowerProps, type BreakerProps } from './types.ts';

/** What a column of an imported gruppförteckning can hold; `panel` selects rows, it is not stored. */
export const CIRCUIT_FIELDS = [
  'designation',
  'panel',
  'rating',
  'phase',
  'kind',
  'circuit',
] as const;
export type CircuitField = (typeof CIRCUIT_FIELDS)[number];

/** Columns of a file without a header: our own export's order (`circuitCsv` in the web app). */
export const POSITIONAL_FIELDS: readonly (CircuitField | null)[] = [
  'designation',
  'rating',
  'phase',
  'kind',
  'circuit',
];

/**
 * Header names per field, Swedish and English, compared lower-case without a parenthesised unit.
 * "Säkring" is ambiguous (the group's name or its size): it is a `weak` name, used only when
 * no strong name claimed the field, and then for the first of its fields that is still free.
 */
export const CSV_HEADERS = {
  strong: {
    designation: [
      'beteckning',
      'grupp',
      'grupp nr',
      'gruppnr',
      'grupp nummer',
      'nr',
      'nummer',
      'designation',
    ],
    panel: ['central', 'centralen', 'panel', 'fördelning', 'fördelningscentral'],
    rating: ['a', 'ampere', 'märkström', 'storlek', 'säkringsstorlek', 'rating', 'current'],
    phase: ['fas', 'poler/fas', 'fas/poler', 'poler', 'phase', 'poles'],
    kind: ['typ', 'säkringstyp', 'type', 'kind'],
    circuit: [
      'benämning',
      'beskrivning',
      'märkning',
      'avser',
      'krets',
      'kretsnamn',
      'namn',
      'circuit',
      'description',
      'label',
    ],
  },
  weak: { säkring: ['designation', 'rating'], fuse: ['designation', 'rating'] },
} as const satisfies {
  strong: Record<CircuitField, readonly string[]>;
  weak: Record<string, readonly CircuitField[]>;
};

const normalizeHeader = (cell: string) =>
  cell
    .replace(/^\uFEFF/, '')
    .replace(/\(.*?\)/g, '')
    .toLocaleLowerCase('sv')
    .replace(/\s+/g, ' ')
    .trim();

/** The field of each header cell, or null; a field is taken by its first column only. */
export function matchHeaders(header: readonly string[]): (CircuitField | null)[] {
  const names = header.map(normalizeHeader);
  const result: (CircuitField | null)[] = names.map(() => null);
  const taken = new Set<CircuitField>();
  const claim = (i: number, field: CircuitField) => {
    if (result[i] !== null || taken.has(field)) return false;
    result[i] = field;
    taken.add(field);
    return true;
  };
  names.forEach((name, i) => {
    for (const field of CIRCUIT_FIELDS) {
      if ((CSV_HEADERS.strong[field] as readonly string[]).includes(name) && claim(i, field)) break;
    }
  });
  names.forEach((name, i) => {
    const fields = (CSV_HEADERS.weak as Record<string, readonly CircuitField[]>)[name];
    for (const field of fields ?? []) if (claim(i, field)) break;
  });
  return result;
}

/** A first row is a header when any of its cells is a known header name. */
export const looksLikeHeader = (row: readonly string[]) =>
  matchHeaders(row).some((f) => f !== null);

/** The mapping for a file's first row: its header, or the positions of our own export. */
export function defaultMapping(first: readonly string[] | undefined): {
  header: boolean;
  fields: (CircuitField | null)[];
} {
  const cells = first ?? [];
  if (looksLikeHeader(cells)) return { header: true, fields: matchHeaders(cells) };
  return { header: false, fields: cells.map((_, i) => POSITIONAL_FIELDS[i] ?? null) };
}

export interface CircuitWarning {
  /** The field whose value could not be read. */
  field: Exclude<CircuitField, 'panel'>;
  value: string;
}

export interface ParsedCircuitRow {
  /** Index of the row among the data rows given, for messages. */
  index: number;
  panel?: string;
  /** The designation as written; it becomes the breaker's label. */
  designation?: string;
  /** 0-based position read from the last number of the designation. */
  slot?: number;
  props: BreakerProps;
  warnings: CircuitWarning[];
}

const KIND_WORDS: readonly [RegExp, NonNullable<BreakerProps['kind']>][] = [
  [/rcbo|personskyddsautomat/i, 'RCBO'],
  [/rcd|jfb|jordfelsbrytare/i, 'RCD'],
  [/mcb|automatsäkring/i, 'MCB'],
];
const CHARACTERISTIC = /^[BCD]\s*(\d+)\b/i;
const FIRST_NUMBER = /\d+(?:[.,]\d+)?/;
const LAST_NUMBER = /(\d+)(?!.*\d)/;

const isRating = (n: number): n is (typeof BREAKER_RATINGS)[number] =>
  (BREAKER_RATINGS as readonly number[]).includes(n);

/** The slot a designation numbers: the last number, 1-based in the file (`C-F3` is slot 2). */
const slotOf = (designation: string) => {
  const n = Number(LAST_NUMBER.exec(designation)?.[1]);
  return n >= 1 ? n - 1 : undefined;
};

/** Cells the free rows of our own export carry in the circuit column. */
const FREE_WORDS = new Set(['ledig', 'free']);

/** Reads one row's values; what cannot be read stays unknown and is listed as a warning. */
export function parseCircuitRow(
  values: Partial<Record<CircuitField, string>>,
  index = 0,
): ParsedCircuitRow {
  const warnings: CircuitWarning[] = [];
  const props: BreakerProps = {};
  const text = (field: CircuitField) => values[field]?.trim() ?? '';

  const designation = text('designation');
  const panel = text('panel');
  const circuit = text('circuit');

  const rating = text('rating');
  let characteristic = false;
  if (rating !== '') {
    const n = Number(FIRST_NUMBER.exec(rating)?.[0].replace(',', '.'));
    if (isRating(n)) props.rating = n;
    else warnings.push({ field: 'rating', value: rating });
    characteristic = CHARACTERISTIC.test(rating);
  }

  const phase = text('phase');
  if (phase !== '') {
    const letter = /^L\s*([123])$/i.exec(phase)?.[1];
    if (letter !== undefined) props.phase = `L${letter}` as 'L1' | 'L2' | 'L3';
    else if (/^3(\s*-?\s*(fas|polig|pol|p))?$|^400\s*v$/i.test(phase)) props.poles = 3;
    else if (/^1(\s*-?\s*(fas|polig|pol|p))?$/i.test(phase)) props.poles = 1;
    else warnings.push({ field: 'phase', value: phase });
  }

  const kind = text('kind');
  if (kind !== '') {
    const found = KIND_WORDS.find(([re]) => re.test(kind));
    const cc = CHARACTERISTIC.exec(kind);
    if (found) props.kind = found[1];
    else if (cc) {
      props.kind = 'MCB';
      const n = Number(cc[1]);
      if (props.rating === undefined && rating === '' && isRating(n)) props.rating = n;
    } else warnings.push({ field: 'kind', value: kind });
  }
  if (characteristic && props.kind === undefined) props.kind = 'MCB';

  if (circuit !== '') props.circuit = circuit;

  const slot = designation === '' ? undefined : slotOf(designation);
  const row: ParsedCircuitRow = { index, props, warnings };
  if (panel !== '') row.panel = panel;
  if (designation !== '') row.designation = designation;
  if (slot !== undefined) row.slot = slot;
  return row;
}

/** A row that says nothing about a circuit: our export's free slots, or a blank line. */
const isFreeRow = (row: ParsedCircuitRow) =>
  row.props.rating === undefined &&
  row.props.phase === undefined &&
  row.props.poles === undefined &&
  row.props.kind === undefined &&
  row.warnings.length === 0 &&
  (row.props.circuit === undefined || FREE_WORDS.has(row.props.circuit.toLocaleLowerCase('sv')));

/** Parses the data rows of a file with the given field per column; free and blank rows are left out. */
export function parseCircuitRows(
  rows: readonly (readonly string[])[],
  fields: readonly (CircuitField | null)[],
): ParsedCircuitRow[] {
  const parsed: ParsedCircuitRow[] = [];
  rows.forEach((cells, index) => {
    const values: Partial<Record<CircuitField, string>> = {};
    fields.forEach((field, i) => {
      if (field !== null && cells[i] !== undefined) values[field] = cells[i];
    });
    const row = parseCircuitRow(values, index);
    if (!isFreeRow(row)) parsed.push(row);
  });
  return parsed;
}

/** The distinct panel names in the rows, in order of appearance. */
export const panelValues = (rows: readonly ParsedCircuitRow[]): string[] => [
  ...new Set(rows.flatMap((r) => (r.panel === undefined ? [] : [r.panel]))),
];

/** The panel to import by default: the one named like the target panel, else the first. */
export function defaultPanelValue(values: readonly string[], label: string): string | undefined {
  const same = (a: string) =>
    a.trim().toLocaleLowerCase('sv') === label.trim().toLocaleLowerCase('sv');
  return values.find(same) ?? values[0];
}

/** The rows of one panel value; all rows when the file has no panel column or `panel` is undefined. */
export const rowsOfPanel = (rows: readonly ParsedCircuitRow[], panel: string | undefined) =>
  panel === undefined ? [...rows] : rows.filter((r) => r.panel === panel);

export interface CircuitImportEntry {
  row: ParsedCircuitRow;
  /** Null when the panel has no room left for the row: it is not imported. */
  slot: number | null;
  /** An existing breaker in that slot is updated (and keeps its connections); otherwise one is added. */
  existing: Id | null;
  /** The label the breaker ends up with. */
  label: string;
}

const fitsPanel = (slots: number) => PowerProps.main_panel.shape.slots.safeParse(slots).success;

/**
 * Where each row goes, in file order: a row with a slot from its designation goes there (the first
 * row for a slot; a repeat is treated as unnumbered), the others take the next free slot after
 * what the panel and the numbered rows occupy.
 */
export function planCircuitImport(
  model: Model,
  panelId: Id,
  rows: readonly ParsedCircuitRow[],
): CircuitImportEntry[] {
  const panel = findDevice(model, panelId)?.device;
  if (!panel || !isPanel(panel)) throw new EditError(`Unknown panel ${panelId}`);
  const { bySlot } = panelSlots(model, panelId);
  const taken = new Set<number>();
  const slots: (number | undefined)[] = rows.map((row) => {
    if (row.slot === undefined || taken.has(row.slot) || !fitsPanel(row.slot + 1)) return undefined;
    taken.add(row.slot);
    return row.slot;
  });
  let next = 0;
  return rows.map((row, i) => {
    let slot = slots[i];
    if (slot === undefined) {
      while (taken.has(next) || bySlot.has(next)) next++;
      if (!fitsPanel(next + 1))
        return { row, slot: null, existing: null, label: row.designation ?? '' };
      slot = next;
      taken.add(slot);
    }
    const existing = bySlot.get(slot)?.[0];
    const label = row.designation ?? existing?.label ?? breakerLabel(panel, slot);
    return { row, slot, existing: existing?.id ?? null, label };
  });
}

const CSV_PROVENANCE: Provenance = { status: 'manual', source: 'csv' };

/**
 * Writes the rows as the breakers of a panel, in one edit: a slot that has a breaker gets the
 * imported props (and label, if the file has a designation) and keeps its connections; the other
 * rows become new breakers, named like `addBreaker` names them when the file has no designation.
 * A panel with a known `slots` grows to hold the highest slot.
 */
export const importCircuitList =
  (panelId: Id, rows: readonly ParsedCircuitRow[], newId: NewId): Edit =>
  (draft, base) => {
    const found = findDevice(base, panelId);
    if (!found || !isPanel(found.device)) throw new EditError(`Unknown panel ${panelId}`);
    const { device: panel, floor } = found;
    const edits: Edit[] = [];
    let highest = 0;
    for (const { row, slot, existing, label } of planCircuitImport(base, panelId, rows)) {
      if (slot === null) continue;
      highest = Math.max(highest, slot + 1);
      if (existing !== null) {
        edits.push(
          updateDevice(existing, {
            props: row.props,
            provenance: CSV_PROVENANCE,
            label,
          }),
        );
      } else {
        const breaker = newBreaker(panel, slot, newId(), newId, row.props, label);
        edits.push(addDevice(floor.id, { ...breaker, provenance: CSV_PROVENANCE }));
      }
    }
    const slots = (panel.props as { slots?: number }).slots;
    if (slots !== undefined && highest > slots) {
      edits.push(updateDevice(panelId, { props: { ...panel.props, slots: highest } }));
    }
    combine(...edits)(draft, base);
  };
