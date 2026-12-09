import { generateProject, type Device, type Model } from '@el-karta/core';
import { breakersOf, sourceOf } from '@el-karta/plugin-power';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { closeChild, openChild, openChildStore } from '@/features/containers/open-child-store';
import { selectTool } from '@/features/floorplan/canvas/base-extension';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { editorStore } from '@/features/floorplan/editor-store';
import { pointer, pt, testCtx } from '@/features/floorplan/walls/test-fixtures';
import { selectPicked } from '@/features/view3d/select';
import { focusDevice } from './focus-device';
import { clearFocus, linkedStore, toggleLinkedMode } from './linked-store';
import { currentLinked, linkedOf, tapLinked } from './use-linked';

const model = (): Model => modelStore.getState().model!;
const floorIds = () => Object.keys(model().floors);
const devices = () => Object.values(model().floors).flatMap((f) => Object.values(f.data.devices));
const first = (test: (d: Device) => boolean) => devices().find(test)!;
const floorOf = (device: Device) =>
  Object.values(model().floors).find((f) => f.data.devices[device.id])!.id;
const asItem = (device: Device) => ({ collection: 'devices' as const, id: device.id });
const focus = () => linkedStore.getState().focus;
const mode = () => linkedStore.getState().mode;
const editor = () => editorStore.getState();

const ctx: Pick<CanvasContext, 'openFloor'> = {
  openFloor: (floorId, selection) => {
    editor().openFloor(floorId, selection);
  },
};

beforeEach(() => {
  modelStore.getState().load(generateProject('medium'), { discardUnsaved: true });
  editor().openFloor(floorIds()[0]!);
  editor().select([]);
  openChildStore.setState({ open: null });
  clearFocus();
});

describe('linked focus', () => {
  it('follows a single selected device and clears on another selection', () => {
    const [a, b] = Object.values(model().floors[floorIds()[0]!]!.data.devices);
    editor().select([asItem(a!)]);
    expect(focus()).toBe(a!.id);
    editor().select([asItem(a!), asItem(b!)]);
    expect(focus()).toBeNull();
    editor().select([asItem(b!)]);
    editor().select([]);
    expect(focus()).toBeNull();
    const wall = Object.keys(model().floors[floorIds()[0]!]!.data.walls)[0]!;
    editor().select([asItem(a!)]);
    editor().select([{ collection: 'walls', id: wall }]);
    expect(focus()).toBeNull();
  });

  it('survives a floor switch', () => {
    const device = Object.values(model().floors[floorIds()[0]!]!.data.devices)[0]!;
    editor().select([asItem(device)]);
    editor().openFloor(floorIds()[1]!);
    expect(editor().selection).toEqual([]);
    expect(focus()).toBe(device.id);
  });

  it('moves to an open breaker and back to its panel', () => {
    const panel = first((d) => d.type === 'main_panel');
    const breaker = breakersOf(model(), panel.id)[0]!;
    editor().openFloor(floorOf(panel), [asItem(panel)]);
    expect(focus()).toBe(panel.id);
    openChild(panel.id, breaker.id);
    expect(focus()).toBe(breaker.id);
    closeChild();
    expect(focus()).toBe(panel.id);
  });
});

describe('focusDevice', () => {
  it('opens a device’s floor and selects it', () => {
    const light = first((d) => d.type === 'ceiling_light' && floorOf(d) !== floorIds()[0]);
    focusDevice(ctx, model(), light.id);
    expect(editor().floorId).toBe(floorOf(light));
    expect(editor().selection).toEqual([asItem(light)]);
    expect(focus()).toBe(light.id);
  });

  it('opens a breaker in its panel', () => {
    const sub = first((d) => d.type === 'sub_panel');
    const breaker = breakersOf(model(), sub.id)[1]!;
    focusDevice(ctx, model(), breaker.id);
    expect(editor().floorId).toBe(floorOf(sub));
    expect(editor().selection).toEqual([asItem(sub)]);
    expect(openChildStore.getState().open).toEqual({ containerId: sub.id, childId: breaker.id });
    expect(focus()).toBe(breaker.id);
  });
});

describe('linked mode', () => {
  const sub = () => first((d) => d.type === 'sub_panel');
  const leaf = () =>
    first(
      (d) =>
        d.type === 'outlet' &&
        sourceOf(model(), d.id) !== null &&
        linkedOf(model(), modelStore.getState().graph!.graph, d.id)?.set.toggles === false,
    );

  it('flips only for the current focus when its set toggles', () => {
    expect(tapLinked(sub().id)).toBe(false);
    focusDevice(ctx, model(), sub().id);
    expect(currentLinked()?.set.path).toEqual([]);
    expect(tapLinked(leaf().id)).toBe(false);
    expect(mode()).toBe('downstream');
    expect(tapLinked(sub().id)).toBe(true);
    expect(mode()).toBe('both');
    expect(currentLinked()?.set.path.length).toBeGreaterThan(0);
    expect(tapLinked(sub().id)).toBe(true);
    expect(mode()).toBe('downstream');
    focusDevice(ctx, model(), leaf().id);
    expect(tapLinked(leaf().id)).toBe(false);
    expect(mode()).toBe('downstream');
  });

  it('starts over at downstream when the focus changes or clears', () => {
    focusDevice(ctx, model(), sub().id);
    toggleLinkedMode();
    expect(mode()).toBe('both');
    editor().select([asItem(sub())]);
    expect(mode()).toBe('both');
    editor().select([asItem(leaf())]);
    expect(mode()).toBe('downstream');
    focusDevice(ctx, model(), sub().id);
    toggleLinkedMode();
    editor().select([]);
    expect(focus()).toBeNull();
    expect(mode()).toBe('downstream');
  });

  it('navigates to a focus kept on another floor instead of flipping', () => {
    const panel = sub();
    const other = floorIds().find((id) => id !== floorOf(panel))!;
    focusDevice(ctx, model(), panel.id);
    editor().openFloor(other);
    expect(focus()).toBe(panel.id);
    focusDevice(ctx, model(), panel.id);
    expect(mode()).toBe('downstream');
    expect(editor().floorId).toBe(floorOf(panel));
    expect(editor().selection).toEqual([asItem(panel)]);

    editor().openFloor(other);
    const item = { floorId: floorOf(panel), collection: 'devices' as const, id: panel.id };
    selectPicked(item, false, () => undefined);
    expect(mode()).toBe('downstream');
    expect(editor().floorId).toBe(floorOf(panel));
    expect(editor().selection).toEqual([asItem(panel)]);
  });

  it('opens a focused breaker whose panel is closed instead of flipping', () => {
    const main = first((d) => d.type === 'main_panel');
    const breaker = breakersOf(model(), main.id).find(
      (b) => linkedOf(model(), modelStore.getState().graph!.graph, b.id)?.set.toggles,
    )!;
    linkedStore.setState({ focus: breaker.id, mode: 'downstream' });
    expect(openChildStore.getState().open).toBeNull();
    focusDevice(ctx, model(), breaker.id);
    expect(mode()).toBe('downstream');
    expect(editor().selection).toEqual([asItem(main)]);
    expect(openChildStore.getState().open).toEqual({ containerId: main.id, childId: breaker.id });
    focusDevice(ctx, model(), breaker.id);
    expect(mode()).toBe('both');
  });

  it('is flipped by a second pick in a list, a plain 3D tap or a plain 2D tap, keeping the selection', () => {
    const panel = sub();
    focusDevice(ctx, model(), panel.id);
    focusDevice(ctx, model(), panel.id);
    expect(mode()).toBe('both');
    const item = { floorId: floorOf(panel), collection: 'devices' as const, id: panel.id };
    selectPicked(item, false, () => undefined);
    expect(mode()).toBe('downstream');
    selectPicked(item, true, () => undefined);
    expect(mode()).toBe('downstream');
    expect(editor().selection).toEqual([]);
    selectPicked(item, true, () => undefined);
    expect(editor().selection).toEqual([asItem(panel)]);
    expect(focus()).toBe(panel.id);
    const tapCtx = { ...testCtx(floorOf(panel)), itemAt: () => asItem(panel) };
    selectTool.onTap!(pointer(pt(0, 0), { kind: 'touch' }), tapCtx);
    expect(mode()).toBe('both');
    expect(editor().selection).toEqual([asItem(panel)]);
  });
});

describe('linkedOf', () => {
  it('groups the focus’s links by floor', () => {
    const outlet = first((d) => d.type === 'outlet' && sourceOf(model(), d.id) !== null);
    focusDevice(ctx, model(), outlet.id);
    const linked = linkedOf(model(), modelStore.getState().graph!.graph, focus()!)!;
    expect(linked.set.focus).toBe(outlet.id);
    expect(linked.byFloor.get(floorOf(outlet))?.focus).toEqual([outlet.id]);
    const main = first((d) => d.type === 'main_panel');
    expect(linked.byFloor.get(floorOf(main))?.path).toContain(main.id);
    expect(linked.set.circuit.length).toBeGreaterThan(0);
  });
});
