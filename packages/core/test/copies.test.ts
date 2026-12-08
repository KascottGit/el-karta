import { applyPatches } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  addCopies,
  applyEdit,
  connectionsOf,
  copyDevice,
  EditError,
  validateModel,
  type CopySite,
  type Device,
  type Model,
} from '../src/index.ts';
import { ModelBuilder } from './builder.ts';

function setup() {
  const b = new ModelBuilder(2);
  const panel = b.floorDevice(0, 'main_panel', ['power-in']);
  const breaker = b.device(0, 'breaker', { kind: 'container', parentId: panel.id, slot: 0 }, [
    'power-out',
  ]);
  const upstairsBreakerPanel = b.floorDevice(1, 'sub_panel', ['power-in']);
  const upBreaker = b.device(
    1,
    'breaker',
    { kind: 'container', parentId: upstairsBreakerPanel.id, slot: 0 },
    ['power-out'],
  );
  const sw = b.floorDevice(0, 'switch', ['power-in', 'control-out']);
  const light = b.floorDevice(0, 'ceiling_light', ['power-in', 'control-in'], {
    label: 'L1',
    props: { note: { a: 1 } },
    count: 2,
    zoneId: 'z',
    attachmentIds: ['photo'],
  });
  const lightUp = b.floorDevice(0, 'ceiling_light', ['power-in', 'control-in']);
  const junction = b.floorDevice(0, 'junction_box', ['power-in', 'power-out']);
  const outlet = b.floorDevice(0, 'outlet', ['power-in']);
  b.connect('circuit', breaker, 'power-out', sw, 'power-in');
  b.connect('circuit', breaker, 'power-out', light, 'power-in');
  b.connect('control', sw, 'control-out', light, 'control-in');
  b.connect('circuit', upBreaker, 'power-out', lightUp, 'power-in');
  b.connect('circuit', breaker, 'power-out', junction, 'power-in');
  b.connect('circuit', junction, 'power-out', outlet, 'power-in');
  return {
    b,
    model: b.build(),
    f0: b.floors[0]!.id,
    f1: b.floors[1]!.id,
    breaker,
    upBreaker,
    sw,
    light,
    lightUp,
    junction,
    outlet,
    panel,
  };
}

const site = (x: number): CopySite => ({ placement: { kind: 'floor', at: { x, y: 2 } } });

const connectionsInto = (model: Model, device: Device) =>
  [...connectionsOf(model)].filter(([c]) => device.ports.some((p) => p.id === c.toPortId));

describe('copyDevice', () => {
  it('keeps type, label, count and props, with fresh ids and no zone, photos or route', () => {
    const { b, light } = setup();
    const copy = copyDevice(light, 'c1', { ...site(4), roomId: 'r1' }, () => b.id());
    expect(copy).toMatchObject({
      id: 'c1',
      type: 'ceiling_light',
      label: 'L1',
      count: 2,
      roomId: 'r1',
      props: { note: { a: 1 } },
      provenance: { status: 'manual' },
    });
    expect(copy.zoneId).toBeUndefined();
    expect(copy.attachmentIds).toBeUndefined();
    expect(copy.ports.map((p) => p.kind)).toEqual(light.ports.map((p) => p.kind));
    expect(copy.ports.some((p) => light.ports.some((q) => q.id === p.id))).toBe(false);
  });
});

describe('addCopies', () => {
  it('keeps connections into the copy from outside the set: the same breaker and switch', () => {
    const { b, model, f0, light, breaker, sw } = setup();
    const copies = [1, 2, 3].map((i) => ({
      from: light.id,
      device: copyDevice(light, `copy${i}`, site(i), () => b.id()),
    }));
    const { model: next } = applyEdit(
      model,
      addCopies(
        f0,
        copies.map((c) => [c]),
        () => b.id(),
      ),
    );
    for (const { device } of copies) {
      expect(next.floors[f0]!.data.devices[device.id]).toEqual(device);
      const into = connectionsInto(next, device).map(([c]) => [c.kind, c.fromPortId]);
      expect(into).toEqual(
        expect.arrayContaining([
          ['circuit', breaker.port('power-out')],
          ['control', sw.port('control-out')],
        ]),
      );
      expect(into).toHaveLength(2);
      for (const [c, doc] of connectionsInto(next, device)) {
        expect(doc).toBe(f0);
        expect(c.route).toBeUndefined();
      }
    }
    const copyIds = new Set(copies.map((c) => c.device.id));
    expect(validateModel(next).filter((i) => i.ids.some((id) => copyIds.has(id)))).toEqual([]);
  });

  it('stores a connection from another floor as a cross-floor connection', () => {
    const { b, model, f1, light } = setup();
    const copy = copyDevice(light, 'up', site(1), () => b.id());
    const { model: next } = applyEdit(
      model,
      addCopies(f1, [[{ from: light.id, device: copy }]], () => b.id()),
    );
    expect(next.floors[f1]!.data.devices.up).toBeDefined();
    const docs = connectionsInto(next, copy).map(([, doc]) => doc);
    expect(docs).toEqual(['project', 'project']);
  });

  it('copies connections inside the set between the copies, and none going out of it', () => {
    const { b, model, f0, sw, light, junction, outlet, breaker } = setup();
    const set = [sw, light].map((d) => ({
      from: d.id,
      device: copyDevice(d, `c-${d.type}`, site(5), () => b.id()),
    }));
    const { model: next } = applyEdit(
      model,
      addCopies(f0, [set], () => b.id()),
    );
    const [swCopy, lightCopy] = set.map((s) => s.device) as [Device, Device];
    const intoLight = connectionsInto(next, lightCopy).map(([c]) => c.fromPortId);
    expect(intoLight).toContain(swCopy.ports.find((p) => p.kind === 'control-out')!.id);
    expect(intoLight).not.toContain(sw.port('control-out'));
    expect(intoLight).toContain(breaker.port('power-out'));

    // The junction box's copy keeps its breaker but does not take over the outlet.
    const jCopy = copyDevice(junction, 'jc', site(6), () => b.id());
    const after = applyEdit(
      next,
      addCopies(f0, [[{ from: junction.id, device: jCopy }]], () => b.id()),
    ).model;
    expect(connectionsInto(after, outlet)).toHaveLength(1);
    const out = jCopy.ports.find((p) => p.kind === 'power-out')!.id;
    expect([...connectionsOf(after)].some(([c]) => c.fromPortId === out)).toBe(false);
  });

  it('is one undo step', () => {
    const { b, model, f0, light } = setup();
    const copy = copyDevice(light, 'c', site(1), () => b.id());
    const result = applyEdit(
      model,
      addCopies(f0, [[{ from: light.id, device: copy }]], () => b.id()),
    );
    expect(applyPatches(result.model, result.inversePatches)).toEqual(model);
  });

  it('refuses unknown originals, container sites, mismatched ports and existing ids', () => {
    const { b, model, f0, light, breaker, outlet } = setup();
    const ok = copyDevice(light, 'c', site(1), () => b.id());
    const run = (sets: Parameters<typeof addCopies>[1]) => () =>
      applyEdit(
        model,
        addCopies(f0, sets, () => b.id()),
      );
    expect(run([[{ from: 'nope', device: ok }]])).toThrow(EditError);
    expect(run([[{ from: breaker.id, device: { ...ok, placement: breaker.placement } }]])).toThrow(
      EditError,
    );
    expect(run([[{ from: outlet.id, device: ok }]])).toThrow(EditError);
    expect(run([[{ from: light.id, device: { ...ok, id: outlet.id } }]])).toThrow(EditError);
    expect(run([[{ from: light.id, device: ok }], [{ from: light.id, device: ok }]])).toThrow(
      EditError,
    );
    expect(() =>
      applyEdit(
        model,
        addCopies('nope', [], () => b.id()),
      ),
    ).toThrow(EditError);
  });
});
