import {
  applyEdit,
  applyModelPatches,
  createRegistry,
  findDevice,
  generateProject,
  validateModel,
  type Id,
  type Model,
} from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { ModelBuilder } from '../../core/test/builder.ts';
import {
  addBreaker,
  breakersOf,
  controlledBy,
  downstreamOf,
  controls,
  loadsOf,
  moveBreaker,
  panelOf,
  panelSlots,
  panelTree,
  POWER_TYPES,
  PowerProps,
  powerPlugin,
  renumberBreakers,
  setSource,
  sourceOf,
  sourcesOf,
  toggleMember,
} from '../src/index.ts';

const registry = createRegistry([powerPlugin]);
let counter = 0;
const newId = (): Id => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;

const wall = { kind: 'wall', wallId: 'w', offset: 0, height: 1, side: 'left' } as const;

/** Two floors: a main panel with two breakers on floor 0, a sub-panel and loads on floor 1. */
function villa() {
  const b = new ModelBuilder(2);
  const main = b.device(0, 'main_panel', wall, ['power-in'], { label: 'C' });
  const sub = b.device(1, 'sub_panel', wall, ['power-in'], { label: 'UC1' });
  const slot = (parentId: Id, n: number) => ({ kind: 'container', parentId, slot: n }) as const;
  const f1 = b.device(0, 'breaker', slot(main.id, 0), ['power-out'], { label: 'C-F1' });
  const f2 = b.device(0, 'breaker', slot(main.id, 1), ['power-out'], { label: 'C-F2' });
  const outlet = b.device(0, 'outlet', wall, ['power-in']);
  const light = b.device(1, 'ceiling_light', wall, ['power-in', 'control-in']);
  const sw = b.device(1, 'switch', wall, ['power-in', 'control-out']);
  b.connect('circuit', f1, 'power-out', outlet, 'power-in');
  return { model: b.build(), main, sub, f1, f2, outlet, light, sw };
}

const run = (model: Model, edit: Parameters<typeof applyEdit>[1]) => {
  const result = applyEdit(model, edit);
  expect(applyModelPatches(result.model, result.inversePatches)).toEqual(model);
  return result.model;
};

describe('power types', () => {
  it('accept empty props for every type', () => {
    for (const type of POWER_TYPES) expect(PowerProps[type].safeParse({}).success).toBe(true);
  });

  it('check breaker and panel props', () => {
    const ok = { rating: 16, poles: 1, phase: 'L2', kind: 'RCBO', circuit: 'Kök' };
    expect(PowerProps.breaker.safeParse(ok).success).toBe(true);
    expect(PowerProps.breaker.safeParse({ rating: 17 }).success).toBe(false);
    expect(PowerProps.breaker.safeParse({ phase: 'L4' }).success).toBe(false);
    expect(PowerProps.main_panel.safeParse({ slots: 24, phases: 3 }).success).toBe(true);
    expect(PowerProps.sub_panel.safeParse({ slots: 0 }).success).toBe(false);
    expect(PowerProps.outlet_3phase.safeParse({ rating: 25 }).success).toBe(false);
  });

  it('validate the synthetic projects without errors or unknown types and kinds', () => {
    for (const size of ['medium', 'large'] as const) {
      const issues = validateModel(generateProject(size), registry);
      const bad = issues.filter(
        (i) =>
          i.severity === 'error' ||
          i.code === 'device.type-unknown' ||
          i.code === 'connection.kind-unknown',
      );
      expect(bad).toEqual([]);
    }
  });

  it('refuse a connection between the wrong port kinds', () => {
    const b = new ModelBuilder();
    const sw = b.device(0, 'switch', wall, ['power-in', 'control-out']);
    const outlet = b.device(0, 'outlet', wall, ['power-in']);
    b.connect('control', sw, 'control-out', outlet, 'power-in');
    const codes = validateModel(b.build(), registry).map((i) => i.code);
    expect(codes).toContain('connection.port-kind-mismatch');
  });
});

describe('power queries', () => {
  it('find sources, loads, breakers and panels', () => {
    const { model, main, f1, f2, outlet } = villa();
    expect(sourceOf(model, outlet.id)?.device.id).toBe(f1.id);
    expect(loadsOf(model, f1.id).map((l) => l.device.id)).toEqual([outlet.id]);
    expect(breakersOf(model, main.id).map((d) => d.id)).toEqual([f1.id, f2.id]);
    expect(panelOf(model, f2.id)?.id).toBe(main.id);
    expect(panelSlots(model, main.id).count).toBe(12);
  });
});

describe('power edits', () => {
  it('setSource replaces the old source in one edit and clears with null', () => {
    const { model, f1, f2, outlet } = villa();
    const moved = run(model, setSource([outlet.id], f2.id, newId));
    expect(sourcesOf(moved, outlet.id).map((l) => l.device.id)).toEqual([f2.id]);
    expect(loadsOf(moved, f1.id)).toEqual([]);
    const cleared = run(moved, setSource([outlet.id], null, newId));
    expect(sourcesOf(cleared, outlet.id)).toEqual([]);
  });

  it('feeds a panel on another floor with a cross-floor feeder', () => {
    const { model, sub, f2 } = villa();
    const fed = run(model, setSource([sub.id], f2.id, newId));
    const [conn] = Object.values(fed.project.data.crossFloorConnections);
    expect(conn?.kind).toBe('feeder');
    expect(sourceOf(fed, sub.id)?.device.id).toBe(f2.id);
  });

  it('toggleMember adds, moves and removes circuit members, and toggles control', () => {
    const { model, f1, f2, outlet, light, sw } = villa();
    const moved = run(model, toggleMember(f2.id, outlet.id, 'circuit', newId));
    expect(sourcesOf(moved, outlet.id).map((l) => l.device.id)).toEqual([f2.id]);
    const removed = run(moved, toggleMember(f2.id, outlet.id, 'circuit', newId));
    expect(sourcesOf(removed, outlet.id)).toEqual([]);
    expect(loadsOf(removed, f1.id)).toEqual([]);
    const on = run(model, toggleMember(sw.id, light.id, 'control', newId));
    expect(controls(on, sw.id).map((l) => l.device.id)).toEqual([light.id]);
    expect(controlledBy(on, light.id).map((l) => l.device.id)).toEqual([sw.id]);
    const off = run(on, toggleMember(sw.id, light.id, 'control', newId));
    expect(controls(off, sw.id)).toEqual([]);
  });

  it('adds a breaker in the first free slot, named after the panel', () => {
    const { model, main, f1 } = villa();
    const gap = run(model, moveBreaker(f1.id, 5));
    const id = newId();
    const added = run(gap, addBreaker(main.id, id, newId, { rating: 16 }));
    const breaker = findDevice(added, id)?.device;
    expect(breaker?.placement).toEqual({ kind: 'container', parentId: main.id, slot: 0 });
    expect(breaker?.label).toBe('C-F1');
    expect(breaker?.props).toEqual({ rating: 16 });
  });

  it('moveBreaker swaps with the breaker in the target slot', () => {
    const { model, main, f1, f2 } = villa();
    const swapped = run(model, moveBreaker(f1.id, 1));
    expect(breakersOf(swapped, main.id).map((d) => d.id)).toEqual([f2.id, f1.id]);
    expect(findDevice(swapped, f1.id)?.device.label).toBe('C-F1');
  });

  it('renumberBreakers renames breakers by slot', () => {
    const { model, main, f1, f2 } = villa();
    const renamed = run(run(model, moveBreaker(f1.id, 1)), renumberBreakers(main.id));
    expect(findDevice(renamed, f1.id)?.device.label).toBe('C-F2');
    expect(findDevice(renamed, f2.id)?.device.label).toBe('C-F1');
  });
});

describe('panelTree', () => {
  it('puts the medium project main panel above its four sub-panels', () => {
    const model = generateProject('medium');
    const { roots, unfed } = panelTree(model);
    expect(roots).toHaveLength(1);
    expect(roots[0]?.panel.label).toBe('C');
    expect(roots[0]?.children.map((n) => n.panel.label)).toEqual(['UC1', 'UC2', 'UC3', 'UC4']);
    expect(roots[0]?.children.every((n) => n.feeder?.type === 'breaker')).toBe(true);
    expect(new Set(roots[0]?.children.map((n) => n.floorId)).size).toBeGreaterThan(1);
    expect(unfed).toEqual([]);
  });

  it('lists a sub-panel without feeder as unfed', () => {
    const { model, sub } = villa();
    expect(panelTree(model).unfed.map((n) => n.panel.id)).toEqual([sub.id]);
  });
});

describe('breaker labels', () => {
  it('leave out the panel name while the panel has none', () => {
    const b = new ModelBuilder();
    const panel = b.device(0, 'main_panel', wall, ['power-in'], { label: '' });
    const id = newId();
    const added = run(b.build(), addBreaker(panel.id, id, newId));
    expect(findDevice(added, id)?.device.label).toBe('F1');
  });
});

describe('downstreamOf', () => {
  it('follows panels, breakers and junction boxes down, and stops at loops', () => {
    const b = new ModelBuilder();
    const main = b.device(0, 'main_panel', wall, ['power-in'], { label: 'C' });
    const f1 = b.device(0, 'breaker', { kind: 'container', parentId: main.id, slot: 0 }, [
      'power-out',
    ]);
    const j1 = b.device(0, 'junction_box', wall, ['power-in', 'power-out']);
    const j2 = b.device(0, 'junction_box', wall, ['power-in', 'power-out']);
    const outlet = b.device(0, 'outlet', wall, ['power-in']);
    b.connect('circuit', f1, 'power-out', j1, 'power-in');
    b.connect('circuit', j1, 'power-out', j2, 'power-in');
    b.connect('circuit', j2, 'power-out', outlet, 'power-in');
    b.connect('circuit', j2, 'power-out', j1, 'power-in');
    const model = b.build();
    expect(downstreamOf(model, main.id)).toEqual(new Set([f1.id, j1.id, j2.id, outlet.id]));
    expect(downstreamOf(model, j2.id)).toEqual(new Set([j1.id, outlet.id]));
  });
});
