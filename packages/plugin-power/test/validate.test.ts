import { createRegistry, generateProject, validateModel, type Issue } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { ModelBuilder } from '../../core/test/builder.ts';
import { powerPlugin, validatePower } from '../src/index.ts';

const registry = createRegistry([powerPlugin]);
const wall = { kind: 'wall', wallId: 'w', offset: 0, height: 1, side: 'left' } as const;
const slot = (parentId: string, n: number) => ({ kind: 'container', parentId, slot: n }) as const;
const codes = (issues: Issue[]) => issues.map((i) => i.code);

describe('power validation', () => {
  it('flags a load without a source, and not once it has one', () => {
    const b = new ModelBuilder();
    const panel = b.device(0, 'main_panel', wall, ['power-in']);
    const breaker = b.device(0, 'breaker', slot(panel.id, 0), ['power-out']);
    const outlet = b.device(0, 'outlet', wall, ['power-in']);
    const found = validatePower(b.build());
    expect(found).toEqual([
      { code: 'power.unassigned', severity: 'warning', ids: [outlet.id], floorId: b.floors[0]!.id },
    ]);
    b.connect('circuit', breaker, 'power-out', outlet, 'power-in');
    expect(codes(validatePower(b.build()))).toEqual([]);
  });

  it('does not ask main panels for a source and asks sub-panels for a feeder', () => {
    const b = new ModelBuilder();
    b.device(0, 'main_panel', wall, ['power-in']);
    const sub = b.device(0, 'sub_panel', wall, ['power-in']);
    const found = validatePower(b.build());
    expect(found.map((i) => [i.code, i.severity, i.ids[0]])).toEqual([
      ['power.panel-no-feeder', 'warning', sub.id],
    ]);
  });

  it('accepts a feeder from a breaker in another panel, across floors', () => {
    const b = new ModelBuilder(2);
    const main = b.device(0, 'main_panel', wall, ['power-in']);
    const breaker = b.device(0, 'breaker', slot(main.id, 0), ['power-out']);
    const sub = b.device(1, 'sub_panel', wall, ['power-in']);
    expect(codes(validatePower(b.build()))).toEqual(['power.panel-no-feeder']);
    b.connect('feeder', breaker, 'power-out', sub, 'power-in');
    expect(codes(validatePower(b.build()))).toEqual([]);
  });

  it('flags a power-in with two sources as an error on the device floor', () => {
    const b = new ModelBuilder(2);
    const main = b.device(0, 'main_panel', wall, ['power-in']);
    const f1 = b.device(0, 'breaker', slot(main.id, 0), ['power-out']);
    const f2 = b.device(0, 'breaker', slot(main.id, 1), ['power-out']);
    const outlet = b.device(1, 'outlet', wall, ['power-in']);
    b.connect('circuit', f1, 'power-out', outlet, 'power-in');
    expect(codes(validatePower(b.build()))).toEqual([]);
    b.connect('circuit', f2, 'power-out', outlet, 'power-in');
    const found = validatePower(b.build());
    expect(found).toEqual([
      {
        code: 'power.multiple-sources',
        severity: 'error',
        ids: [outlet.id],
        floorId: b.floors[1]!.id,
      },
    ]);
  });

  it('asks lights, not emergency lights, for a switch', () => {
    const b = new ModelBuilder();
    const main = b.device(0, 'main_panel', wall, ['power-in']);
    const breaker = b.device(0, 'breaker', slot(main.id, 0), ['power-out']);
    const light = b.device(0, 'ceiling_light', wall, ['power-in', 'control-in']);
    const emergency = b.device(0, 'emergency_light', wall, ['power-in']);
    const sw = b.device(0, 'switch', wall, ['power-in', 'control-out']);
    for (const d of [light, emergency, sw])
      b.connect('circuit', breaker, 'power-out', d, 'power-in');
    const found = validatePower(b.build());
    expect(found.map((i) => [i.code, i.severity, i.ids[0]])).toEqual([
      ['power.light-no-switch', 'info', light.id],
    ]);
    b.connect('control', sw, 'control-out', light, 'control-in');
    expect(codes(validatePower(b.build()))).toEqual([]);
  });

  it('flags a breaker outside a panel', () => {
    const b = new ModelBuilder();
    const main = b.device(0, 'main_panel', wall, ['power-in']);
    b.device(0, 'breaker', slot(main.id, 0), ['power-out']);
    expect(codes(validatePower(b.build()))).toEqual([]);
    const loose = b.device(0, 'breaker', { kind: 'floor', at: { x: 1, y: 1 } }, ['power-out']);
    const box = b.device(0, 'junction_box', wall, ['power-in', 'power-out']);
    const inBox = b.device(0, 'breaker', slot(box.id, 0), ['power-out']);
    const found = validatePower(b.build()).filter((i) => i.code === 'power.breaker-not-in-panel');
    expect(found.map((i) => i.ids[0]).sort()).toEqual([loose.id, inBox.id].sort());
    expect(found.every((i) => i.severity === 'error')).toBe(true);
  });

  it('warns about an uneven phase load only above both thresholds', () => {
    const phased = (loads: [string, number][]) => {
      const b = new ModelBuilder();
      const panel = b.device(0, 'main_panel', wall, ['power-in']);
      loads.forEach(([phase, rating], n) => {
        b.device(0, 'breaker', slot(panel.id, n), ['power-out'], {
          props: { poles: 1, phase, rating },
        });
      });
      return { panel, issues: validatePower(b.build()) };
    };
    const uneven = phased([
      ['L1', 16],
      ['L1', 16],
      ['L2', 10],
      ['L3', 10],
    ]);
    expect(uneven.issues).toEqual([
      {
        code: 'power.phase-imbalance',
        severity: 'warning',
        ids: [uneven.panel.id],
        floorId: expect.any(String) as string,
        params: { l1: 32, l2: 10, l3: 10 },
      },
    ]);
    // 10 A over 32 A is more than 30 %, but not more than 16 A.
    const mild = phased([
      ['L1', 16],
      ['L2', 6],
      ['L3', 6],
    ]);
    expect(codes(mild.issues)).toEqual([]);
    // 18 A of 80 A is above 16 A but under 30 %.
    const balanced = phased([
      ['L1', 63],
      ['L1', 16],
      ['L2', 63],
      ['L3', 63],
    ]);
    expect(codes(balanced.issues)).toEqual([]);
    // Breakers without a known phase or rating, and three-pole ones, do not count.
    const b = new ModelBuilder();
    const panel = b.device(0, 'main_panel', wall, ['power-in']);
    b.device(0, 'breaker', slot(panel.id, 0), [], { props: { poles: 3, phase: 'L1', rating: 63 } });
    b.device(0, 'breaker', slot(panel.id, 1), [], { props: { poles: 1, rating: 63 } });
    expect(codes(validatePower(b.build()))).toEqual([]);
  });

  it('is part of validateModel through the registry', () => {
    const b = new ModelBuilder();
    b.device(0, 'outlet', wall, ['power-in']);
    expect(codes(validateModel(b.build(), registry))).toContain('power.unassigned');
  });
});

describe('power validation on the synthetic projects', () => {
  const count = (issues: Issue[]) => {
    const counts: Record<string, number> = {};
    for (const { code } of issues) counts[code] = (counts[code] ?? 0) + 1;
    return counts;
  };

  it('leaves only the uneven phase split on the medium project', () => {
    const issues = validatePower(generateProject('medium'));
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
    // Round-robin phases over mixed 10 A and 16 A breakers leave one panel uneven.
    expect(count(issues)).toEqual({ 'power.phase-imbalance': 1 });
  });

  it('adds a small share of the 50 ms validation budget on the large project', () => {
    const model = generateProject('large');
    validatePower(model);
    const start = performance.now();
    validatePower(model);
    const ms = performance.now() - start;
    expect(ms).toBeLessThan(25);
  });
});
