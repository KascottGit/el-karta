import { generateProject, type Device } from '@el-karta/core';
import { circuitRows, type CircuitRow } from '@el-karta/plugin-power';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { circuitCsv, csvFileName, filterRows, NO_FILTERS, rowCells } from './circuit-table';

const t = i18n.t.bind(i18n);

const breaker = (slot: number, props: Device['props'], label = `F${slot + 1}`): Device => ({
  id: `b${slot}`,
  domain: 'power',
  type: 'breaker',
  label,
  placement: { kind: 'container', parentId: 'p', slot },
  props,
  ports: [],
  provenance: { status: 'manual' },
});

const row = (
  slot: number,
  b: Device | null,
  rooms: string[] = [],
  floors: string[] = [],
): CircuitRow => ({
  slot,
  breaker: b,
  props: (b?.props ?? {}),
  loads: b ? [{ device: b, floorId: 'f' }] : [],
  rooms,
  floors,
});

const rows: CircuitRow[] = [
  row(0, breaker(0, { rating: 16, poles: 1, phase: 'L1', kind: 'MCB', circuit: 'Kök uttag' }), [
    'Kök',
  ]),
  row(1, breaker(1, { rating: 10, poles: 1, phase: 'L2', circuit: 'Belysning' }), ['Hall', 'Kök']),
  row(2, breaker(2, { rating: 25, poles: 3, phase: 'L2', kind: 'RCBO' })),
  row(3, null),
];

const slots = (list: readonly CircuitRow[]) => list.map((r) => r.slot);

describe('filterRows', () => {
  it('keeps everything, free slots included, without filters', () => {
    expect(slots(filterRows(rows, NO_FILTERS))).toEqual([0, 1, 2, 3]);
  });

  it('hides free slots on request and while any other filter is on', () => {
    expect(slots(filterRows(rows, { ...NO_FILTERS, showFree: false }))).toEqual([0, 1, 2]);
    expect(slots(filterRows(rows, { ...NO_FILTERS, kind: 'MCB' }))).toEqual([0]);
  });

  it('matches text on the circuit label or a room, case-insensitively', () => {
    expect(slots(filterRows(rows, { ...NO_FILTERS, text: 'kök' }))).toEqual([0, 1]);
    expect(slots(filterRows(rows, { ...NO_FILTERS, text: 'BELYS' }))).toEqual([1]);
    expect(slots(filterRows(rows, { ...NO_FILTERS, text: 'hall' }))).toEqual([1]);
  });

  it('filters on phase for 1-pole breakers only', () => {
    expect(slots(filterRows(rows, { ...NO_FILTERS, phase: 'L2' }))).toEqual([1]);
    expect(slots(filterRows(rows, { ...NO_FILTERS, phase: 'L1' }))).toEqual([0]);
  });

  it('finds breakers without a circuit label', () => {
    expect(slots(filterRows(rows, { ...NO_FILTERS, unlabelled: true }))).toEqual([2]);
  });
});

describe('circuitCsv', () => {
  const parse = (csv: string) =>
    Papa.parse<string[]>(csv.slice(1), { delimiter: ';', skipEmptyLines: true }).data;

  it('starts with a BOM and the header, and separates with semicolons', () => {
    const lines = circuitCsv(rows, t).split('\r\n');
    expect(lines[0]).toBe('﻿Beteckning;Märkström (A);Poler/fas;Typ;Krets;Enheter;Rum;Våningar');
    expect(lines[1]).toBe('F1;16;L1;MCB;Kök uttag;1;Kök;');
  });

  it('quotes a label with a semicolon and quotes and reads back unchanged', () => {
    const tricky = row(0, breaker(0, { rating: 16, circuit: 'Spis; "ugn"' }), ['Kök', 'Hall']);
    const csv = circuitCsv([tricky], t);
    expect(csv).toContain('"Spis; ""ugn"""');
    expect(parse(csv)[1]).toEqual(rowCells(tricky, t));
    expect(parse(csv)[1]?.[4]).toBe('Spis; "ugn"');
  });

  it('writes free slots and 3-pole breakers as the table shows them', () => {
    const lines = circuitCsv(rows, t).split('\r\n');
    expect(lines[3]).toBe('F3;25;3-polig;RCBO;;1;;');
    expect(lines[4]).toBe('F4;;;;Ledig;;;');
  });

  it('does not let a label run as a spreadsheet formula', () => {
    const csv = circuitCsv([row(0, breaker(0, { circuit: '=SUM(A1)' }))], t);
    expect(csv).not.toContain(';=SUM');
  });
});

describe('on the medium project', () => {
  it('lists every slot of the main panel and filters by phase', () => {
    const model = generateProject('medium');
    const panels = Object.values(model.floors)
      .flatMap((f) => Object.values(f.data.devices))
      .filter((d) => d.type === 'main_panel' || d.type === 'sub_panel');
    const all = panels
      .map((p) => circuitRows(model, p.id))
      .reduce((a, b) => (b.length > a.length ? b : a));
    const l2 = filterRows(all, { ...NO_FILTERS, phase: 'L2' });
    expect(l2.length).toBeGreaterThan(0);
    expect(l2.length).toBeLessThan(all.length);
    expect(l2.every((r) => r.props.phase === 'L2' && r.props.poles !== 3)).toBe(true);
    expect(circuitCsv(l2, t).trim().split('\r\n')).toHaveLength(l2.length + 1);
  });
});

describe('csvFileName', () => {
  it('slugs the panel name and keeps å ä ö', () => {
    expect(csvFileName('Huvudcentral 1')).toBe('huvudcentral-1-gruppforteckning.csv');
    expect(csvFileName('Källare')).toBe('källare-gruppforteckning.csv');
    expect(csvFileName('')).toBe('central-gruppforteckning.csv');
  });
});
