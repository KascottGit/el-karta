import {
  buildGraph,
  createRegistry,
  generateProject,
  linkedSet,
  type Id,
  type Model,
} from '@el-karta/core';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { ModelBuilder } from '../../core/test/builder.ts';
import { circuitRows, panelTree, powerLinked, powerPlugin, sourceOf } from '../src/index.ts';

const registry = createRegistry([powerPlugin]);
const wall = { kind: 'wall', wallId: 'w', offset: 0, height: 1, side: 'left' } as const;
const slot = (parentId: Id, n: number) => ({ kind: 'container', parentId, slot: n }) as const;

/**
 * Floor 0: main panel C with F1 (kitchen outlet and a junction box feeding a light) and F2
 * (feeder to UC1 on floor 1). Floor 1: UC1 with F1 feeding a light and its switch, which also
 * switches the junction box's light; a stray outlet.
 */
function house() {
  const b = new ModelBuilder(2);
  const kitchen = b.room(0, [], { name: 'Kök' });
  const hall = b.room(1, [], { name: 'Hall' });
  const main = b.device(0, 'main_panel', wall, ['power-in'], { label: 'C' });
  const f1 = b.device(0, 'breaker', slot(main.id, 0), ['power-out'], {
    label: 'C-F1',
    props: { rating: 10, phase: 'L1', circuit: 'Kök' },
  });
  const f2 = b.device(0, 'breaker', slot(main.id, 2), ['power-out'], { label: 'C-F3' });
  const outlet = b.device(0, 'outlet', wall, ['power-in'], { roomId: kitchen.id });
  const box = b.device(0, 'junction_box', wall, ['power-in', 'power-out']);
  const boxLight = b.device(0, 'wall_light', wall, ['power-in', 'control-in'], {
    roomId: kitchen.id,
  });
  const sub = b.device(1, 'sub_panel', wall, ['power-in'], { label: 'UC1' });
  const subF1 = b.device(1, 'breaker', slot(sub.id, 0), ['power-out'], { label: 'UC1-F1' });
  const light = b.device(1, 'ceiling_light', wall, ['power-in', 'control-in'], {
    roomId: hall.id,
  });
  const sw = b.device(1, 'switch', wall, ['power-in', 'control-out'], { roomId: hall.id });
  const stray = b.device(1, 'outlet', wall, ['power-in']);
  b.connect('circuit', f1, 'power-out', outlet, 'power-in');
  b.connect('circuit', f1, 'power-out', box, 'power-in');
  b.connect('circuit', box, 'power-out', boxLight, 'power-in');
  b.connect('feeder', f2, 'power-out', sub, 'power-in');
  b.connect('circuit', subF1, 'power-out', light, 'power-in');
  b.connect('circuit', subF1, 'power-out', sw, 'power-in');
  b.connect('control', sw, 'control-out', light, 'control-in');
  b.connect('control', sw, 'control-out', boxLight, 'control-in');
  const model = b.build();
  return { model, main, f1, f2, outlet, box, boxLight, sub, subF1, light, sw, stray };
}

const linked = (model: Model, id: Id) =>
  linkedSet(registry, { model, graph: buildGraph(model) }, id);
const sorted = (ids: readonly Id[]) => [...ids].sort();

describe('powerLinked', () => {
  const h = house();

  it('gives a load its path to the root, its circuit and nothing else', () => {
    const set = linked(h.model, h.outlet.id);
    expect(set?.path).toEqual([h.f1.id, h.main.id]);
    expect(sorted(set?.circuit ?? [])).toEqual(sorted([h.box.id, h.boxLight.id]));
    expect(set?.control).toEqual([]);
  });

  it('follows a circuit through a junction box, both ways', () => {
    const set = linked(h.model, h.boxLight.id);
    expect(set?.path).toEqual([h.box.id, h.f1.id, h.main.id]);
    expect(set?.circuit).toEqual([h.outlet.id]);
    expect(set?.control).toEqual([h.sw.id]);
  });

  it('crosses floors through a feeder, and shows a light’s switch and a switch’s light', () => {
    const light = linked(h.model, h.light.id);
    expect(light?.path).toEqual([h.subF1.id, h.sub.id, h.f2.id, h.main.id]);
    // The switch shares the light's circuit, so it is listed there and not again under control.
    expect(light?.circuit).toEqual([h.sw.id]);
    expect(light?.control).toEqual([]);
    const sw = linked(h.model, h.sw.id);
    expect(sw?.circuit).toEqual([h.light.id]);
    expect(sw?.control).toEqual([h.boxLight.id]);
  });

  it('gives a breaker its panel upward and everything it feeds', () => {
    const set = linked(h.model, h.f2.id);
    expect(set?.path).toEqual([h.main.id]);
    expect(sorted(set?.circuit ?? [])).toEqual(sorted([h.sub.id, h.subF1.id, h.light.id, h.sw.id]));
  });

  it('gives a panel its feeder upward and everything below it', () => {
    const sub = linked(h.model, h.sub.id);
    expect(sub?.path).toEqual([h.f2.id, h.main.id]);
    expect(sorted(sub?.circuit ?? [])).toEqual(sorted([h.subF1.id, h.light.id, h.sw.id]));
    const main = linked(h.model, h.main.id);
    expect(main?.path).toEqual([]);
    expect(main?.circuit).toHaveLength(9);
  });

  it('leaves an unfed device alone, and gives unknown devices no set', () => {
    expect(linked(h.model, h.stray.id)).toEqual({
      focus: h.stray.id,
      path: [],
      circuit: [],
      control: [],
    });
    expect(linked(h.model, 'gone')).toBeNull();
  });

  it('never lists the focus or one device twice on the medium project', () => {
    const model = generateProject('medium');
    const graph = buildGraph(model);
    const panel = panelTree(model).roots[0]!.children[0]!.panel;
    const outlet = Object.values(model.floors)
      .flatMap((f) => Object.values(f.data.devices))
      .find((d) => d.type === 'outlet' && sourceOf(model, d.id))!;
    for (const id of [outlet.id, panel.id]) {
      const set = powerLinked({ model, graph }, id);
      const all = [...set.path, ...set.circuit, ...set.control];
      expect(new Set(all).size).toBe(all.length);
      expect(all).not.toContain(id);
    }
    expect(powerLinked({ model, graph }, outlet.id).path.at(-1)).toBe(
      panelTree(model).roots[0]!.panel.id,
    );
  });

  it('stays well inside the select budget on the large project', () => {
    const model = generateProject('large');
    const graph = buildGraph(model);
    const devices = Object.values(model.floors).flatMap((f) => Object.values(f.data.devices));
    const outlet = devices.find((d) => d.type === 'outlet' && sourceOf(model, d.id))!;
    const sub = devices.find((d) => d.type === 'sub_panel')!;
    const main = devices.find((d) => d.type === 'main_panel')!;
    const slack = process.env['PERF_BUDGET'] === '1' ? 1 : 5;
    for (const id of [outlet.id, sub.id, main.id]) {
      const start = performance.now();
      linkedSet(registry, { model, graph }, id);
      expect(performance.now() - start).toBeLessThan(20 * slack);
    }
  });
});

describe('circuitRows', () => {
  it('lists every slot with its breaker, loads, rooms and floors', () => {
    const h = house();
    const rows = circuitRows(h.model, h.main.id);
    expect(rows.map((r) => r.slot)).toEqual([...Array(12).keys()]);
    const [f1, free, f3] = rows;
    expect(f1?.breaker?.id).toBe(h.f1.id);
    expect(f1?.props).toEqual({ rating: 10, phase: 'L1', circuit: 'Kök' });
    expect(sorted(f1?.loads.map((l) => l.device.id) ?? [])).toEqual(
      sorted([h.outlet.id, h.box.id, h.boxLight.id]),
    );
    expect(f1?.rooms).toEqual(['Kök']);
    expect(free?.breaker).toBeNull();
    expect(free?.loads).toEqual([]);
    // A feeder's load is the sub-panel itself, not what is behind it.
    expect(f3?.loads.map((l) => l.device.id)).toEqual([h.sub.id]);
    expect(f3?.floors).toEqual([h.model.floors[f3!.loads[0]!.floorId]!.name]);
  });

  it('gives each breaker of a doubly taken slot a row, and drops invalid props', () => {
    const b = new ModelBuilder(1);
    const panel = b.device(0, 'main_panel', wall, ['power-in'], { props: { slots: 2 } });
    b.device(0, 'breaker', slot(panel.id, 0), ['power-out'], { props: { rating: 17 } });
    b.device(0, 'breaker', slot(panel.id, 0), ['power-out']);
    const rows = circuitRows(b.build(), panel.id);
    expect(rows.map((r) => r.slot)).toEqual([0, 0, 1]);
    expect(rows[0]?.props).toEqual({});
  });
});
