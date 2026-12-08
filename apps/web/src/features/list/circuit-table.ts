import type { CircuitRow } from '@el-karta/plugin-power';
import type { TFunction } from 'i18next';
import Papa from 'papaparse';

export interface ListFilters {
  /** Matches the circuit label or a room name, case-insensitively. */
  text: string;
  /** A phase, matched on 1-pole breakers only; '' for any. */
  phase: string;
  kind: string;
  /** Only breakers without a circuit label. */
  unlabelled: boolean;
  /** Show free slots; they are hidden while any other filter is on, as they match none. */
  showFree: boolean;
}

export const NO_FILTERS: ListFilters = {
  text: '',
  phase: '',
  kind: '',
  unlabelled: false,
  showFree: true,
};

const lower = (s: string) => s.toLocaleLowerCase('sv');

export function filterRows(rows: readonly CircuitRow[], f: ListFilters): CircuitRow[] {
  const text = lower(f.text.trim());
  const narrowed = text !== '' || f.phase !== '' || f.kind !== '' || f.unlabelled;
  return rows.filter((row) => {
    if (!row.breaker) return f.showFree && !narrowed;
    const { circuit, phase, poles, kind } = row.props;
    if (f.phase !== '' && (poles === 3 || phase !== f.phase)) return false;
    if (f.kind !== '' && kind !== f.kind) return false;
    if (f.unlabelled && circuit !== undefined && circuit.trim() !== '') return false;
    if (text === '') return true;
    return [circuit ?? '', ...row.rooms].some((s) => lower(s).includes(text));
  });
}

/** The cells of a row, in column order; shared by the table and the CSV so they cannot differ. */
export function rowCells(row: CircuitRow, t: TFunction): string[] {
  const designation = row.breaker?.label || t('power.breaker.slot', { n: row.slot + 1 });
  if (!row.breaker) return [designation, '', '', '', t('list.free'), '', '', ''];
  const { rating, poles, phase, kind, circuit } = row.props;
  return [
    designation,
    rating === undefined ? '' : String(rating),
    poles === 3 ? t('power.breaker.poles', { poles: 3 }) : (phase ?? ''),
    kind ?? '',
    circuit ?? '',
    String(row.loads.length),
    row.rooms.join(', '),
    row.floors.join(', '),
  ];
}

export const COLUMN_KEYS = [
  'designation',
  'rating',
  'phase',
  'kind',
  'circuit',
  'loads',
  'rooms',
  'floors',
] as const;

export const columnLabels = (t: TFunction) => COLUMN_KEYS.map((k) => t(`list.columns.${k}`));

const BOM = '﻿';

/** Semicolon-separated with a BOM, which is what Swedish Excel opens as UTF-8 without asking. */
export function circuitCsv(rows: readonly CircuitRow[], t: TFunction): string {
  const csv = Papa.unparse(
    { fields: columnLabels(t), data: rows.map((row) => rowCells(row, t)) },
    { delimiter: ';', newline: '\r\n', escapeFormulae: true },
  );
  return BOM + csv + '\r\n';
}

/** A file-name-safe slug that keeps å ä ö, e.g. "Huvudcentral 1" → "huvudcentral-1". */
export const slug = (name: string) =>
  name
    .toLocaleLowerCase('sv')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

export const csvFileName = (panelName: string) =>
  `${slug(panelName) || 'central'}-gruppforteckning.csv`;
