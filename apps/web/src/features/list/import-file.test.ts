import { applyEdit, generateProject, removeDevice, type Model } from '@el-karta/core';
import {
  breakersOf,
  circuitRows,
  defaultMapping,
  importCircuitList,
  parseCircuitRows,
} from '@el-karta/plugin-power';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { circuitCsv } from './circuit-table';
import { decodeCsv, parseCsvText } from './import-file';

const t = i18n.t.bind(i18n);
const bytes = (path: string) => {
  const b = readFileSync(new URL(path, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('decodeCsv and parseCsvText', () => {
  it('reads the Excel fixture as Windows-1252 and finds the semicolon delimiter', () => {
    const rows = parseCsvText(
      decodeCsv(
        bytes('../../../../../packages/plugin-power/test/fixtures/gruppforteckning-excel.csv'),
      ),
    );
    expect(rows[0]).toEqual(['Central', 'Grupp nr', 'Säkring', 'Fas', 'Typ', 'Avser']);
    expect(rows).toHaveLength(19);
    expect(rows[14]?.[5]).toBe('Utebelysning; garage');
    expect(rows[1]?.[5]).toBe('Belysning kök, hall');
  });

  it('keeps UTF-8, drops a BOM, and detects commas and tabs', () => {
    const utf8 = new TextEncoder().encode('﻿Grupp,Krets\nF1,Köksuttag\n');
    expect(parseCsvText(decodeCsv(utf8.buffer))).toEqual([
      ['Grupp', 'Krets'],
      ['F1', 'Köksuttag'],
    ]);
    expect(parseCsvText('Grupp\tKrets\nF1\tKök\n\n')).toEqual([
      ['Grupp', 'Krets'],
      ['F1', 'Kök'],
    ]);
  });
});

describe('round trip of the M6 export', () => {
  const base = generateProject('medium');
  const panels = Object.values(base.floors)
    .flatMap((f) => Object.values(f.data.devices))
    .filter((d) => d.type === 'main_panel' || d.type === 'sub_panel');

  const emptied = (model: Model, panelId: string) =>
    breakersOf(model, panelId).reduce((m, b) => applyEdit(m, removeDevice(b.id)).model, model);

  it.each(['main_panel', 'sub_panel'])('imports the export of a %s into an empty panel', (type) => {
    const panel = panels.find((p) => p.type === type && breakersOf(base, p.id).length > 0);
    expect(panel).toBeDefined();
    const original = circuitRows(base, panel!.id).filter((r) => r.breaker);
    expect(original.length).toBeGreaterThan(1);

    const csv = circuitCsv(circuitRows(base, panel!.id), t);
    const table = parseCsvText(decodeCsv(new TextEncoder().encode(csv).buffer));
    const mapping = defaultMapping(table[0]);
    expect(mapping.header).toBe(true);
    const rows = parseCircuitRows(table.slice(1), mapping.fields);
    expect(rows.flatMap((r) => r.warnings)).toEqual([]);

    let n = 0;
    const empty = emptied(base, panel!.id);
    expect(breakersOf(empty, panel!.id)).toHaveLength(0);
    const next = applyEdit(
      empty,
      importCircuitList(
        panel!.id,
        rows,
        () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      ),
    ).model;

    const pick = (r: (typeof original)[number]) => ({
      slot: r.slot,
      label: r.breaker?.label,
      rating: r.props.rating,
      phase: r.props.phase,
      poles3: r.props.poles === 3,
      kind: r.props.kind,
      circuit: r.props.circuit,
    });
    const after = circuitRows(next, panel!.id).filter((r) => r.breaker);
    expect(after.map(pick)).toEqual(original.map(pick));
  });
});
