import { applyEdit, applyModelPatches, type Device, type Id, type Model } from '@el-karta/core';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ModelBuilder } from '../../core/test/builder.ts';
import {
  addBreaker,
  breakersOf,
  circuitRows,
  defaultMapping,
  defaultPanelValue,
  importCircuitList,
  matchHeaders,
  panelSlots,
  panelValues,
  parseCircuitRow,
  parseCircuitRows,
  planCircuitImport,
  rowsOfPanel,
  type CircuitField,
} from '../src/index.ts';

let counter = 0;
const newId = (): Id => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;
const wall = { kind: 'wall', wallId: 'w', offset: 0, height: 1, side: 'left' } as const;
const slotIn = (parentId: Id, slot: number) => ({ kind: 'container', parentId, slot }) as const;

const row = (v: Partial<Record<CircuitField, string>>) => parseCircuitRow(v);

describe('matchHeaders', () => {
  it('matches Swedish and English names, ignoring case, BOM and units', () => {
    expect(matchHeaders(['﻿Beteckning', 'Märkström (A)', 'Poler/fas', 'Typ', 'Krets'])).toEqual([
      'designation',
      'rating',
      'phase',
      'kind',
      'circuit',
    ]);
    expect(matchHeaders(['Central', 'GRUPP', 'Ampere', 'Phase', 'Beskrivning', 'Enheter'])).toEqual(
      ['panel', 'designation', 'rating', 'phase', 'circuit', null],
    );
  });

  it('reads Säkring as the size when Grupp nr already names the group, else as the designation', () => {
    expect(matchHeaders(['Grupp nr', 'Säkring'])).toEqual(['designation', 'rating']);
    expect(matchHeaders(['Säkring', 'Avser'])).toEqual(['designation', 'circuit']);
  });

  it('gives a field to its first column only', () => {
    expect(matchHeaders(['Nr', 'Grupp'])).toEqual(['designation', null]);
  });

  it('uses the export order for a file without a header', () => {
    expect(defaultMapping(['C-F1', '16', 'L1', 'MCB', 'Kök', '3', 'Kök', 'Plan 1'])).toEqual({
      header: false,
      fields: ['designation', 'rating', 'phase', 'kind', 'circuit', null, null, null],
    });
    expect(defaultMapping(['Grupp', 'Krets']).header).toBe(true);
  });
});

describe('parseCircuitRow', () => {
  it('takes the slot from the last number of the designation', () => {
    expect(row({ designation: 'F3' }).slot).toBe(2);
    expect(row({ designation: 'C-F3' }).slot).toBe(2);
    expect(row({ designation: '3' }).slot).toBe(2);
    expect(row({ designation: 'A1-F12' }).slot).toBe(11);
    expect(row({ designation: 'Kök' }).slot).toBeUndefined();
    expect(row({ designation: '0' }).slot).toBeUndefined();
    expect(row({ designation: 'C-F3' }).designation).toBe('C-F3');
  });

  it('takes the rating from the first number and keeps it only if it is a standard size', () => {
    for (const v of ['16', '16A', '16 A', 'C16', '16,0']) {
      expect(row({ rating: v }).props.rating).toBe(16);
    }
    const odd = row({ rating: '17' });
    expect(odd.props.rating).toBeUndefined();
    expect(odd.warnings).toEqual([{ field: 'rating', value: '17' }]);
    expect(row({ rating: 'stor' }).warnings).toHaveLength(1);
  });

  it('reads phases and poles', () => {
    expect(row({ phase: 'L2' }).props).toEqual({ phase: 'L2' });
    expect(row({ phase: 'l 3' }).props).toEqual({ phase: 'L3' });
    for (const v of ['3', '3-fas', '3-polig', '3P', '400V', '3 fas']) {
      expect(row({ phase: v }).props, v).toEqual({ poles: 3 });
    }
    expect(row({ phase: '1-fas' }).props).toEqual({ poles: 1 });
    expect(row({ phase: 'röd' }).warnings).toEqual([{ field: 'phase', value: 'röd' }]);
  });

  it('reads kinds, and a characteristic with a size gives MCB', () => {
    expect(row({ kind: 'MCB' }).props.kind).toBe('MCB');
    for (const v of ['RCD', 'JFB', 'Jordfelsbrytare']) {
      expect(row({ kind: v }).props.kind).toBe('RCD');
    }
    for (const v of ['RCBO', 'Personskyddsautomat']) {
      expect(row({ kind: v }).props.kind).toBe('RCBO');
    }
    expect(row({ kind: 'C10' }).props).toEqual({ kind: 'MCB', rating: 10 });
    expect(row({ kind: 'B10', rating: '16' }).props).toEqual({ kind: 'MCB', rating: 16 });
    expect(row({ rating: 'C16' }).props).toEqual({ kind: 'MCB', rating: 16 });
    expect(row({ rating: 'C16', kind: 'RCBO' }).props.kind).toBe('RCBO');
    expect(row({ kind: 'okänd' }).warnings).toEqual([{ field: 'kind', value: 'okänd' }]);
  });

  it('leaves empty cells unknown without a warning', () => {
    const r = row({ rating: '', phase: ' ', kind: '', circuit: '' });
    expect(r.props).toEqual({});
    expect(r.warnings).toEqual([]);
  });
});

const fixture = readFileSync(new URL('./fixtures/gruppforteckning-excel.csv', import.meta.url));
const excelRows = new TextDecoder('windows-1252')
  .decode(fixture)
  .split(/\r?\n/)
  .filter((l) => l !== '')
  .map((l) => l.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '')));

describe('the Excel fixture', () => {
  const [header, ...data] = excelRows;
  const mapping = defaultMapping(header);
  const rows = parseCircuitRows(data, mapping.fields);

  it('is matched on its header and read as Windows-1252', () => {
    expect(mapping).toEqual({
      header: true,
      fields: ['panel', 'designation', 'rating', 'phase', 'kind', 'circuit'],
    });
    expect(rows.find((r) => r.designation === '14')?.props.circuit).toBe('Utebelysning; garage');
  });

  it('lists the panel column and picks the panel named like the target', () => {
    expect(panelValues(rows)).toEqual(['A1', 'U1']);
    expect(defaultPanelValue(['A1', 'U1'], 'u1')).toBe('U1');
    expect(defaultPanelValue(['A1', 'U1'], 'Central')).toBe('A1');
    expect(rowsOfPanel(rows, 'U1')).toHaveLength(2);
  });

  it('reads the quirky values and warns on the one it cannot read (15 A)', () => {
    const a1 = rowsOfPanel(rows, 'A1');
    expect(a1).toHaveLength(16);
    expect(a1[0]?.props).toEqual({
      rating: 10,
      phase: 'L1',
      kind: 'MCB',
      circuit: 'Belysning kök, hall',
    });
    expect(a1[4]?.props).toEqual({ rating: 16, poles: 3, circuit: 'Spis' });
    expect(a1[15]?.props).toEqual({
      rating: 40,
      kind: 'RCD',
      circuit: 'Jordfelsbrytare grupp 1-12',
    });
    expect(a1[14]?.props).toEqual({ circuit: 'Reserv' });
    expect(a1.flatMap((r) => r.warnings)).toEqual([{ field: 'rating', value: '15' }]);
    expect(rows.find((r) => r.designation === '10')?.props.rating).toBe(13);
    expect(rowsOfPanel(rows, 'U1')[1]?.props).toEqual({
      rating: 16,
      poles: 3,
      circuit: 'Garage motorvärmare',
    });
  });
});

it('reads a file without a header by position', () => {
  const data = [
    ['C-F1', '16', 'L1', 'MCB', 'Kök'],
    ['C-F2', '10', '3', '', 'Ugn'],
  ];
  const { header, fields } = defaultMapping(data[0]);
  expect(header).toBe(false);
  expect(parseCircuitRows(data, fields).map((r) => r.props)).toEqual([
    { rating: 16, phase: 'L1', kind: 'MCB', circuit: 'Kök' },
    { rating: 10, poles: 3, circuit: 'Ugn' },
  ]);
});

it('leaves out free and blank rows', () => {
  const fields: CircuitField[] = ['designation', 'rating', 'circuit'];
  const rows = parseCircuitRows(
    [
      ['F1', '', 'Ledig'],
      ['', '', ''],
      ['F2', '', ''],
      ['F3', '10', 'Kök'],
    ],
    fields,
  );
  expect(rows.map((r) => r.designation)).toEqual(['F3']);
});

function panelModel(slots?: number) {
  const b = new ModelBuilder();
  const panel = b.device(0, 'main_panel', wall, ['power-in'], {
    label: 'C',
    ...(slots === undefined ? {} : { props: { slots } }),
  });
  return { b, panel };
}

const slotOfBreaker = ({ placement }: Device) =>
  placement.kind === 'container' ? placement.slot : -1;

describe('importCircuitList', () => {
  const rows = (...designations: (string | undefined)[]) =>
    designations.map((designation, index) =>
      parseCircuitRow(
        { ...(designation ? { designation } : {}), rating: '16', circuit: `K${index}` },
        index,
      ),
    );

  it('plans numbered rows to their slots and the others to the next free ones', () => {
    const { b, panel } = panelModel();
    b.device(0, 'breaker', slotIn(panel.id, 0), ['power-out'], { label: 'x' });
    const model = b.build();
    const plan = planCircuitImport(model, panel.id, rows('F3', undefined, 'F3', undefined));
    expect(plan.map((p) => p.slot)).toEqual([2, 1, 3, 4]);
    expect(plan.map((p) => p.existing)).toEqual([null, null, null, null]);
    expect(planCircuitImport(model, panel.id, rows('F1'))[0]?.existing).not.toBeNull();
  });

  it('adds breakers named like addBreaker when the file has no designation, and marks provenance', () => {
    const { b, panel } = panelModel();
    const model = b.build();
    const next = applyEdit(
      model,
      importCircuitList(panel.id, rows('Grupp 2', undefined), newId),
    ).model;
    const breakers = breakersOf(next, panel.id).sort((x, y) => slotOfBreaker(x) - slotOfBreaker(y));
    expect(breakers.map((x) => x.label)).toEqual(['C-F1', 'Grupp 2']);
    const viaAdd = breakersOf(
      applyEdit(model, addBreaker(panel.id, newId(), newId)).model,
      panel.id,
    );
    expect(breakers[0]?.label).toBe(viaAdd[0]?.label);
    for (const x of breakers) {
      expect(x.provenance).toEqual({ status: 'manual', source: 'csv' });
      expect(x.ports).toHaveLength(1);
      expect(x.props).toMatchObject({ rating: 16 });
    }
  });

  it('updates a breaker in place, keeping its id and connections', () => {
    const { b, panel } = panelModel();
    const old = b.device(0, 'breaker', slotIn(panel.id, 1), ['power-out'], {
      label: 'old',
      props: { rating: 10, phase: 'L1' },
    });
    const load = b.device(0, 'outlet', wall, ['power-in']);
    b.connect('circuit', old, 'power-out', load, 'power-in');
    const model = b.build();
    const next = applyEdit(model, importCircuitList(panel.id, rows(undefined, 'F2'), newId)).model;
    const after = breakersOf(next, panel.id);
    expect(after).toHaveLength(2);
    const updated = after.find((x) => x.id === old.id);
    expect(updated?.label).toBe('F2');
    expect(updated?.props).toEqual({ rating: 16, circuit: 'K1' });
    expect(circuitRows(next, panel.id)[1]?.loads.map((l) => l.device.id)).toEqual([load.id]);
    const unnamed = applyEdit(
      model,
      importCircuitList(panel.id, rows(undefined, undefined), newId),
    ).model;
    expect(breakersOf(unnamed, panel.id).find((x) => x.id === old.id)?.label).toBe('old');
  });

  it('grows a known slot count, and leaves an unknown one derived', () => {
    const sized = panelModel(4);
    const grown = applyEdit(
      sized.b.build(),
      importCircuitList(sized.panel.id, rows('F9'), newId),
    ).model;
    expect(panelSlots(grown, sized.panel.id).count).toBe(9);
    const small = applyEdit(
      sized.b.build(),
      importCircuitList(sized.panel.id, rows('F2'), newId),
    ).model;
    expect(panelSlots(small, sized.panel.id).count).toBe(4);
    const open = panelModel();
    const derived = applyEdit(
      open.b.build(),
      importCircuitList(open.panel.id, rows('F20'), newId),
    ).model;
    expect(panelSlots(derived, open.panel.id).count).toBe(20);
  });

  it('puts a number beyond the largest panel in the next free slot', () => {
    const { b, panel } = panelModel(96);
    expect(planCircuitImport(b.build(), panel.id, rows('F500'))[0]?.slot).toBe(0);
  });

  it('leaves out rows that do not fit in the largest panel, without writing an invalid slot count', () => {
    const { b, panel } = panelModel(96);
    const model = b.build();
    const plan = planCircuitImport(model, panel.id, rows(...Array<undefined>(100).fill(undefined)));
    expect(plan.filter((p) => p.slot !== null)).toHaveLength(96);
    expect(plan.slice(96).map((p) => p.slot)).toEqual([null, null, null, null]);
    const next = applyEdit(
      model,
      importCircuitList(panel.id, rows(...Array<undefined>(100).fill(undefined)), newId),
    ).model;
    expect(breakersOf(next, panel.id)).toHaveLength(96);
    expect(panelSlots(next, panel.id).count).toBe(96);
    const open = panelModel();
    const after = applyEdit(
      open.b.build(),
      importCircuitList(open.panel.id, rows(...Array<undefined>(100).fill(undefined)), newId),
    ).model;
    expect(breakersOf(after, open.panel.id)).toHaveLength(96);
  });

  it('is one edit: one inverse patch set restores the model', () => {
    const { b, panel } = panelModel(4);
    const model: Model = b.build();
    const result = applyEdit(model, importCircuitList(panel.id, rows('F1', 'F2', 'F9'), newId));
    expect(breakersOf(result.model, panel.id)).toHaveLength(3);
    expect(applyModelPatches(result.model, result.inversePatches)).toEqual(model);
  });

  it('refuses something that is not a panel', () => {
    const { b } = panelModel();
    const outlet = b.device(0, 'outlet', wall, ['power-in']);
    expect(() => applyEdit(b.build(), importCircuitList(outlet.id, rows('F1'), newId))).toThrow();
  });
});
