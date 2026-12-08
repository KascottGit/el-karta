import { ModelBuilder } from '../../../../../packages/core/test/builder';
import { findDevice, generateProject, type Device, type Id, type Model } from '@el-karta/core';
import {
  breakersOf,
  controls,
  isPanel,
  loadsOf,
  setSource,
  sourceOf,
  sourcesOf,
} from '@el-karta/plugin-power';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { modelStore } from '@/model/store';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { editorStore } from '@/features/floorplan/editor-store';
import { pointer, pt, testCtx } from '@/features/floorplan/walls/test-fixtures';
import { openChild, openChildStore } from '@/features/containers/open-child-store';
import { CONNECT_TOOL, connectStore } from './connect-store';
import {
  connectRings,
  connectTool,
  finishConnect,
  refusalFor,
  startConnect,
  tapDevice,
} from './connect-tool';
import { panelsFedBy } from './feeding';
import { sourceGroups, takesSource } from './source-options';
import { asPower } from './power-edits';

const model = (): Model => modelStore.getState().model!;
const floorIds = () => Object.keys(model().floors);
const devicesOn = (floorIndex: number) =>
  Object.values(model().floors[floorIds()[floorIndex]!]!.data.devices);
const firstOf = (floorIndex: number, type: string): Device => {
  const device = devicesOn(floorIndex).find((d) => d.type === type);
  if (!device) throw new Error(`no ${type} on floor ${String(floorIndex)}`);
  return device;
};
const mainPanel = () => firstOf(0, 'main_panel');
const mainBreakers = () => breakersOf(model(), mainPanel().id);
const breakerAt = (i: number) => mainBreakers()[i]!;
const sourceId = (deviceId: Id) => sourceOf(model(), deviceId)?.device.id;
const apply = (edit: Parameters<ReturnType<typeof modelStore.getState>['apply']>[0]) => {
  modelStore.getState().apply(edit);
};
let counter = 0;
const newId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;

let ctx: CanvasContext;
let openFloor: ReturnType<typeof vi.fn<CanvasContext['openFloor']>>;

beforeEach(() => {
  modelStore.getState().load(generateProject('medium'), { discardUnsaved: true });
  const floorId = floorIds()[0]!;
  openFloor = vi.fn<CanvasContext['openFloor']>();
  ctx = { ...testCtx(floorId), openFloor };
  editorStore.getState().openFloor(floorId);
  editorStore.getState().setTool('select');
  editorStore.getState().select([]);
  connectStore.setState({ source: null, refusal: null });
  openChildStore.setState({ open: null });
});

describe('connect tool', () => {
  it('starts from a breaker with nothing selected, and a tap adds a device as one undo step', () => {
    const outlet = firstOf(0, 'outlet');
    const before = sourceId(outlet.id);
    const breaker = mainBreakers().find((b) => b.id !== before)!;
    editorStore.getState().select([{ collection: 'devices', id: mainPanel().id }]);
    startConnect({ id: breaker.id, kind: 'circuit' });
    expect(editorStore.getState().tool).toBe(CONNECT_TOOL);
    expect(editorStore.getState().selection).toEqual([]);

    tapDevice(outlet.id);
    expect(sourcesOf(model(), outlet.id).map((l) => l.device.id)).toEqual([breaker.id]);
    expect(sourcesOf(model(), outlet.id)[0]?.connection.kind).toBe('circuit');
    modelStore.getState().undo();
    expect(sourceId(outlet.id)).toBe(before);
  });

  it('removes a member on a second tap', () => {
    const outlet = firstOf(0, 'outlet');
    startConnect({ id: breakerAt(0).id, kind: 'circuit' });
    tapDevice(outlet.id);
    expect(sourceId(outlet.id)).toBe(breakerAt(0).id);
    tapDevice(outlet.id);
    expect(sourcesOf(model(), outlet.id)).toEqual([]);
  });

  it('moves a device between breakers without ever leaving it two sources', () => {
    const outlet = firstOf(0, 'outlet');
    startConnect({ id: breakerAt(0).id, kind: 'circuit' });
    tapDevice(outlet.id);
    connectStore.setState({ source: { id: breakerAt(1).id, kind: 'circuit' } });
    tapDevice(outlet.id);
    expect(sourcesOf(model(), outlet.id).map((l) => l.device.id)).toEqual([breakerAt(1).id]);
    expect(loadsOf(model(), breakerAt(0).id).some((l) => l.device.id === outlet.id)).toBe(false);
  });

  it('toggles the lights a switch controls', () => {
    const sw = firstOf(0, 'switch');
    const light = devicesOn(0).find(
      (d) =>
        d.type === 'ceiling_light' && !controls(model(), sw.id).some((l) => l.device.id === d.id),
    )!;
    startConnect({ id: sw.id, kind: 'control' });
    tapDevice(light.id);
    expect(controls(model(), sw.id).some((l) => l.device.id === light.id)).toBe(true);
    tapDevice(light.id);
    expect(controls(model(), sw.id).some((l) => l.device.id === light.id)).toBe(false);
  });

  it('taps through the canvas hit test, and ignores what is not a device', () => {
    const outlet = firstOf(0, 'outlet');
    startConnect({ id: breakerAt(0).id, kind: 'circuit' });
    const before = model();
    connectTool.onTap!(pointer(pt(0, 0)), {
      ...ctx,
      itemAt: () => ({ collection: 'walls', id: 'x' }),
    });
    expect(model()).toBe(before);
    connectTool.onTap!(pointer(pt(0, 0)), {
      ...ctx,
      itemAt: () => ({ collection: 'devices', id: outlet.id }),
    });
    expect(sourceId(outlet.id)).toBe(breakerAt(0).id);
  });

  describe('refuses, without an edit, and says why', () => {
    const refused = (deviceId: Id) => {
      const before = model();
      tapDevice(deviceId);
      expect(model()).toBe(before);
      return connectStore.getState().refusal;
    };

    it('the source itself, a light for a switch that is not a light, and devices without power', () => {
      const sw = firstOf(0, 'switch');
      startConnect({ id: sw.id, kind: 'control' });
      expect(refused(sw.id)).toBe('source');
      expect(refused(firstOf(0, 'outlet').id)).toBe('noControlIn');
      const furniture = { ...firstOf(0, 'outlet'), domain: 'furnishing', ports: [] };
      expect(refusalFor(model(), { id: breakerAt(0).id, kind: 'circuit' }, furniture)).toBe(
        'noPowerIn',
      );
    });

    it('a main panel, and a panel fed from its own breaker or a breaker below it', () => {
      startConnect({ id: breakerAt(0).id, kind: 'circuit' });
      expect(refused(mainPanel().id)).toBe('mainPanel');

      const [a, b] = Object.values(model().floors)
        .flatMap((f) => Object.values(f.data.devices))
        .filter((d) => d.type === 'sub_panel');
      if (!a || !b) throw new Error('two sub-panels expected');
      const aBreaker = breakersOf(model(), a.id)[0]!;
      const bBreaker = breakersOf(model(), b.id)[0]!;
      apply(setSource([b.id], aBreaker.id, newId));

      connectStore.setState({ source: { id: aBreaker.id, kind: 'circuit' } });
      expect(refusalFor(model(), connectStore.getState().source!, a)).toBe('ownPanel');
      connectStore.setState({ source: { id: bBreaker.id, kind: 'circuit' } });
      expect(refusalFor(model(), connectStore.getState().source!, a)).toBe('feedsSource');
    });

    it('clears the notice on the next tap that connects', () => {
      startConnect({ id: breakerAt(0).id, kind: 'circuit' });
      expect(refused(mainPanel().id)).toBe('mainPanel');
      tapDevice(firstOf(0, 'outlet').id);
      expect(connectStore.getState().refusal).toBeNull();
    });
  });

  it('keeps its source across a floor switch, so a sub-panel on floor 2 is fed from floor 1', () => {
    const breaker = mainBreakers().find((b) => loadsOf(model(), b.id).length === 0) ?? breakerAt(0);
    const sub = firstOf(1, 'sub_panel');
    startConnect({ id: breaker.id, kind: 'circuit' });
    // What the workspace does on a floor switch.
    const floor2 = floorIds()[1]!;
    connectTool.onDeactivate!(testCtx(floor2));
    editorStore.getState().openFloor(floor2);
    expect(connectStore.getState().source).toEqual({ id: breaker.id, kind: 'circuit' });
    expect(editorStore.getState().tool).toBe(CONNECT_TOOL);

    tapDevice(sub.id);
    const link = sourceOf(model(), sub.id)!;
    expect(link.device.id).toBe(breaker.id);
    expect(link.connection.kind).toBe('feeder');
    expect(model().project.data.crossFloorConnections[link.connection.id]).toBeDefined();
    expect(sourcesOf(model(), sub.id)).toHaveLength(1);
  });

  it('drops its source when another tool takes over', () => {
    startConnect({ id: breakerAt(0).id, kind: 'circuit' });
    editorStore.getState().setTool('power');
    expect(connectStore.getState().source).toBeNull();
  });

  it('started from the toolbar, a tap on a switch picks it as the source', () => {
    editorStore.getState().setTool(CONNECT_TOOL);
    tapDevice(firstOf(0, 'outlet').id);
    expect(connectStore.getState()).toMatchObject({ source: null, refusal: 'noSource' });
    const sw = firstOf(0, 'switch');
    tapDevice(sw.id);
    expect(connectStore.getState().source).toEqual({ id: sw.id, kind: 'control' });
  });

  describe('Klar', () => {
    it('selects a breaker’s panel with the breaker open', () => {
      startConnect({ id: breakerAt(2).id, kind: 'circuit' });
      finishConnect(ctx);
      expect(editorStore.getState().tool).toBe('select');
      expect(editorStore.getState().selection).toEqual([
        { collection: 'devices', id: mainPanel().id },
      ]);
      expect(openChildStore.getState().open).toEqual({
        containerId: mainPanel().id,
        childId: breakerAt(2).id,
      });
      expect(connectStore.getState().source).toBeNull();
    });

    it('opens the source’s floor when the tool ended on another one', () => {
      startConnect({ id: breakerAt(0).id, kind: 'circuit' });
      const floor2 = floorIds()[1]!;
      editorStore.getState().openFloor(floor2);
      finishConnect({ ...ctx, floorId: floor2 });
      expect(openFloor).toHaveBeenCalledWith(floorIds()[0], [
        { collection: 'devices', id: mainPanel().id },
      ]);
    });

    it('Escape ends it and selects a switch again', () => {
      const sw = firstOf(0, 'switch');
      startConnect({ id: sw.id, kind: 'control' });
      const handled = connectTool.onKeyDown!({ key: 'Escape' } as KeyboardEvent, ctx);
      expect(handled).toBe(true);
      expect(editorStore.getState().selection).toEqual([{ collection: 'devices', id: sw.id }]);
      expect(openChildStore.getState().open).toBeNull();
    });
  });

  it('rings the members on this floor and the source', () => {
    const sw = firstOf(0, 'switch');
    const floor = model().floors[floorIds()[0]!]!.data;
    const rings = connectRings(model(), floor, { id: sw.id, kind: 'control' });
    expect(rings.members).toHaveLength(controls(model(), sw.id).length);
    expect(rings.members.length).toBeGreaterThan(0);
    expect(rings.source).not.toBeNull();
    const other = model().floors[floorIds()[1]!]!.data;
    expect(connectRings(model(), other, { id: sw.id, kind: 'control' })).toEqual({
      members: [],
      source: null,
    });
  });
});

describe('breaker view', () => {
  it('closes when its panel is no longer selected', () => {
    const panel = mainPanel().id;
    editorStore.getState().select([{ collection: 'devices', id: panel }]);
    openChild(panel, breakerAt(0).id);
    editorStore.getState().select([{ collection: 'devices', id: panel }]);
    expect(openChildStore.getState().open).not.toBeNull();
    editorStore.getState().select([]);
    expect(openChildStore.getState().open).toBeNull();
  });
});

describe('source picker options', () => {
  const allBreakers = () =>
    Object.values(model().floors).flatMap((f) =>
      Object.values(f.data.devices).filter((d) => d.type === 'breaker'),
    );

  it('lists every breaker of the project by panel, main panel first, with its floor', () => {
    const groups = sourceGroups(model(), [firstOf(0, 'outlet').id]);
    expect(groups.flatMap((g) => g.breakers.map((b) => b.id)).sort()).toEqual(
      allBreakers()
        .map((b) => b.id)
        .sort(),
    );
    expect(groups[0]?.panel.id).toBe(mainPanel().id);
    expect(groups[0]?.floorName).toBe(model().floors[floorIds()[0]!]!.name);
    expect(groups.every((g) => isPanel(g.panel))).toBe(true);
  });

  it('leaves out a sub-panel’s own breakers and those of the panels it feeds', () => {
    const subs = Object.values(model().floors)
      .flatMap((f) => Object.values(f.data.devices))
      .filter((d) => d.type === 'sub_panel');
    const [a, b, c] = subs;
    if (!a || !b || !c) throw new Error('three sub-panels expected');
    apply(setSource([b.id], breakersOf(model(), a.id)[0]!.id, newId));
    apply(setSource([c.id], breakersOf(model(), b.id)[0]!.id, newId));

    const offered = (id: Id) =>
      new Set(sourceGroups(model(), [id]).flatMap((g) => g.breakers.map((x) => x.id)));
    const forA = offered(a.id);
    for (const panel of [a, b, c]) {
      for (const breaker of breakersOf(model(), panel.id)) expect(forA.has(breaker.id)).toBe(false);
    }
    expect(forA.has(breakerAt(0).id)).toBe(true);
    expect(panelsFedBy(model(), a.id)).toEqual(new Set([a.id, b.id, c.id]));

    // A multi-selection excludes for every selected panel.
    const forAll = offered(c.id);
    expect(forAll.has(breakersOf(model(), a.id)[0]!.id)).toBe(true);
    expect(forAll.has(breakersOf(model(), c.id)[0]!.id)).toBe(false);
  });

  it('stops at a feeding loop', () => {
    const [a, b] = Object.values(model().floors)
      .flatMap((f) => Object.values(f.data.devices))
      .filter((d) => d.type === 'sub_panel');
    if (!a || !b) throw new Error('two sub-panels expected');
    apply(setSource([b.id], breakersOf(model(), a.id)[0]!.id, newId));
    apply(setSource([a.id], breakersOf(model(), b.id)[0]!.id, newId));
    expect(panelsFedBy(model(), a.id)).toEqual(new Set([a.id, b.id]));
  });

  it('is offered for loads and sub-panels, not main panels', () => {
    const power = (d: Device) => asPower(findDevice(model(), d.id)?.device)!;
    expect(takesSource([power(firstOf(0, 'outlet')), power(firstOf(1, 'sub_panel'))])).toBe(true);
    expect(takesSource([power(mainPanel())])).toBe(false);
    expect(takesSource([])).toBe(false);
  });
});

describe('loops through junction boxes', () => {
  it('refuses feeding a junction box from one it feeds', () => {
    const b = new ModelBuilder();
    const wall = { kind: 'wall', wallId: 'w', offset: 0, height: 1, side: 'left' } as const;
    const j1 = b.device(0, 'junction_box', wall, ['power-in', 'power-out']);
    const j2 = b.device(0, 'junction_box', wall, ['power-in', 'power-out']);
    b.connect('circuit', j1, 'power-out', j2, 'power-in');
    const built = b.build();
    expect(refusalFor(built, { id: j2.id, kind: 'circuit' }, j1)).toBe('feedsSource');
    expect(refusalFor(built, { id: j1.id, kind: 'circuit' }, j2)).toBeNull();
  });
});
