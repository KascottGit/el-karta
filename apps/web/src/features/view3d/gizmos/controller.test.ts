import { putSpaceItem, removeSpaceItem, type Vec3 } from '@el-karta/core';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PointerInput } from '@/features/floorplan/canvas/gestures';
import { setSnapping } from '@/features/floorplan/snapping/snapping';
import { projectWith } from '@/features/floorplan/walls/test-fixtures';
import { editorStore } from '@/features/floorplan/editor-store';
import { wallsStore } from '@/features/floorplan/walls/walls-store';
import { modelStore } from '@/model/store';
import { drawnFrame, fromDrawn, toDrawn, type DrawnFrame } from '../geometry/stacking';
import { FloorFixture, pt } from '../geometry/test-fixtures';
import { floorMeshes } from '../meshes/floor-meshes';
import { toThree } from '../meshes/merged';
import { placeObject } from '../meshes/placement';
import { SceneRegistry } from '../scene-registry';
import { GizmoController } from './controller';
import { HANDLE_GLYPH, type WallHandleMode } from '@/ui/theme/handles';
import { gizmoHandles, type GizmoTarget } from './handles';
import { gizmoStore } from './preview-store';
import { drawnAt } from './screen';

const SIZE = { width: 800, height: 600 };
const BASE = 3;

/** The same drags on a floor at its plan origin and on one turned and shifted in the building. */
const FRAMES = [
  ['an unplaced floor', drawnFrame(undefined, BASE)],
  ['a placed floor', drawnFrame({ offset: { x: 9, y: -4 }, rotation: 55 }, BASE)],
] as const;
let frame: DrawnFrame = FRAMES[0][1];

/** A point of the scene, in three.js coordinates, in the floor's own plan. */
const local = (world: Vector3): Vec3 => fromDrawn(frame, { x: world.x, y: world.z, z: world.y });

const input = (at: { x: number; y: number }, extra: Partial<PointerInput> = {}): PointerInput => ({
  id: 1,
  kind: 'mouse',
  button: 0,
  buttons: 1,
  x: at.x,
  y: at.y,
  time: 0,
  panKey: false,
  shiftKey: false,
  altKey: false,
  modKey: false,
  ...extra,
});

/** An L of walls with a window, on a floor drawn in `frame`, seen from the south and above. */
/** A wall's gizmo shows the handles of one mode at a time, as in the editor. */
function setup(
  target: (ids: { top: string; window: string }) => GizmoTarget,
  mode: WallHandleMode = 'move',
) {
  const fixture = new FloorFixture(2.5);
  const top = fixture.wall(pt(0, 4), pt(6, 4), { thickness: 0.2 });
  fixture.wall(pt(6, 4), pt(6, 0), { thickness: 0.2 });
  const window = fixture.opening(top.id, 'window', 1, 1.2, 1.2, 0.9);
  const { model, floorId } = projectWith();
  model.floors[floorId] = { ...model.floors[floorId]!, data: fixture.data };
  modelStore.getState().load(model, { discardUnsaved: true });

  const registry = new SceneRegistry();
  const group = new Group();
  placeObject(group, frame);
  const floor = model.floors[floorId];
  registry.floors.set(floorId, { group, frame, meshes: floorMeshes(floor), pickables: [] });
  const gizmo = target({ top: top.id, window: window.id });
  const handles = gizmoHandles(fixture.data, gizmo, { mode, detach: false });
  registry.showGizmo({ floorId, target: gizmo, handles });

  const camera = new PerspectiveCamera(50, SIZE.width / SIZE.height, 0.1, 100);
  const world = (at: Vec3) => new Vector3(...toThree(toDrawn(frame, at)));
  camera.position.copy(world({ x: 3, y: 12, z: 8 }));
  camera.lookAt(world({ x: 3, y: 4, z: 1 }));
  camera.updateMatrixWorld();
  const view = { camera, size: SIZE };
  const screen = (at: Vec3) => {
    const ndc = world(at).project(camera);
    return { x: ((ndc.x + 1) / 2) * SIZE.width, y: ((1 - ndc.y) / 2) * SIZE.height };
  };
  editorStore.getState().openFloor(floorId, [gizmo]);
  const controller = new GizmoController(registry);
  const data = () => modelStore.getState().model!.floors[floorId]!.data;
  /** Where a handle is drawn, in plan coordinates, moved by `by`. */
  const drawnPlus = (name: Parameters<GizmoController['handlePosition']>[1], by: Vec3): Vec3 => {
    const gizmo = registry.gizmo!;
    const handle = gizmo.handles.find((h) => h.name === name)!;
    group.updateMatrixWorld();
    const at = local(drawnAt(camera, SIZE, group, handle).centre);
    return { x: at.x + by.x, y: at.y + by.y, z: at.z + by.z };
  };
  /** Presses a handle, starts dragging it and moves the pointer `by` from where it is drawn. */
  const dragBy = (name: Parameters<GizmoController['handlePosition']>[1], by: Vec3) => {
    const to = drawnPlus(name, by);
    const start = input(controller.handlePosition(view, name)!);
    controller.press(view, start);
    controller.start(view, start);
    controller.move(view, input(screen(to)));
    return input(screen(to));
  };
  return { controller, view, screen, data, top, window, floorId, dragBy, drawnPlus, registry };
}

beforeEach(() => {
  gizmoStore.setState({ preview: null, active: null });
  setSnapping(true);
});

describe.each(FRAMES)('GizmoController on %s', (_label, drawn) => {
  beforeEach(() => {
    frame = drawn;
  });

  it('grabs a handle only within reach, farther for a finger', () => {
    const { controller, view } = setup(({ window }) => ({ collection: 'openings', id: window }));
    const at = controller.handlePosition(view, 'top')!;
    expect(controller.handleAt(view, at.x, at.y, 'mouse')?.name).toBe('top');
    expect(controller.handleAt(view, at.x + 18, at.y - 2, 'mouse')).toBeNull();
    expect(controller.handleAt(view, at.x + 18, at.y - 2, 'touch')?.name).toBe('top');
    expect(controller.press(view, input({ x: 5, y: 5 }))).toBe(false);
    expect(controller.holds(1)).toBe(false);
  });

  it('gives the screen direction that drags an axis handle the positive way', () => {
    const { controller, view, screen } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    const a = screen({ x: 1.6, y: 4, z: 1.5 });
    const b = screen({ x: 1.7, y: 4, z: 1.5 });
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const axis = controller.handleAxis(view, 'slide')!;
    expect(axis.x).toBeCloseTo((b.x - a.x) / length, 2);
    expect(axis.y).toBeCloseTo((b.y - a.y) / length, 2);
    expect(controller.handleAxis(view, 'top')!.y).toBeLessThan(-0.9);
  });

  it('previews a slide without touching the model, and commits it as one edit on release', () => {
    const { controller, view, screen, data, window, floorId } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    const start = input(controller.handlePosition(view, 'slide')!);
    expect(controller.press(view, start)).toBe(true);
    expect(controller.holds(1)).toBe(true);
    expect(controller.start(view, start)).toBe(true);
    expect(gizmoStore.getState().active).toBe('slide');
    // The pointer over the point half a metre further along the wall, at the handle's height.
    controller.move(view, input(screen({ x: 2.1, y: 4, z: 1.5 })));
    const preview = gizmoStore.getState().preview;
    expect(preview?.floorId).toBe(floorId);
    expect(preview?.data.openings[window.id]?.offset).toBeCloseTo(1.5, 6);
    expect(data().openings[window.id]?.offset).toBe(1);
    expect(modelStore.getState().past).toHaveLength(0);

    controller.end(view, input(screen({ x: 2.1, y: 4, z: 1.5 })));
    expect(data().openings[window.id]?.offset).toBe(1.5);
    expect(modelStore.getState().past).toHaveLength(1);
    expect(gizmoStore.getState()).toEqual({ preview: null, active: null, snap: null });
  });

  it('drops the preview on cancel and leaves the data alone', () => {
    const { controller, view, screen, data, window, drawnPlus } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    const start = input(controller.handlePosition(view, 'end')!);
    controller.press(view, start);
    controller.start(view, start);
    controller.move(view, input(screen(drawnPlus('end', { x: 0.8, y: 0, z: 0 }))));
    expect(gizmoStore.getState().preview?.data.openings[window.id]?.width).toBeCloseTo(2, 6);
    controller.cancel();
    expect(gizmoStore.getState().preview).toBeNull();
    expect(data().openings[window.id]?.width).toBe(1.2);
    expect(modelStore.getState().past).toHaveLength(0);
  });

  it('drags a corner in the plane at the top of the wall, on a raised floor', () => {
    const { controller, view, screen, data, top } = setup(
      ({ top }) => ({
        collection: 'walls',
        id: top,
      }),
      'corners',
    );
    const start = input(controller.handlePosition(view, 'corner-a')!);
    controller.press(view, start);
    controller.start(view, start);
    const to = input(screen({ x: 0.5, y: 3.25, z: 2.5 }), { altKey: true });
    controller.move(view, to);
    controller.end(view, to);
    expect(data().walls[top.id]?.a.x).toBeCloseTo(0.5, 6);
    expect(data().walls[top.id]?.a.y).toBeCloseTo(3.25, 6);
  });

  it.each([
    ['Ctrl/Cmd held at the start', true, false, false],
    ['the "Lossa hörn" toggle on', false, true, false],
    ['neither', false, false, true],
  ])('detaches a corner with %s', (_label, modKey, detach, follows) => {
    const { controller, view, screen, data, top } = setup(
      ({ top }) => ({
        collection: 'walls',
        id: top,
      }),
      'corners',
    );
    wallsStore.setState({ detach });
    const start = input(controller.handlePosition(view, 'corner-b')!, { modKey });
    controller.press(view, start);
    controller.start(view, start);
    const to = input(screen({ x: 5.5, y: 4.5, z: 2.5 }), { altKey: true });
    controller.move(view, to);
    controller.end(view, to);
    const side = Object.values(data().walls).find((w) => w.id !== top.id)!;
    expect(data().walls[top.id]?.b.x).toBeCloseTo(5.5, 6);
    expect(side.a.x).toBeCloseTo(follows ? 5.5 : 6, 6);
    expect(modelStore.getState().past).toHaveLength(1);
  });

  it('moves a wall along its normal, its neighbour following', () => {
    const { controller, view, screen, data, top, registry } = setup(({ top }) => ({
      collection: 'walls',
      id: top,
    }));
    const start = input(controller.handlePosition(view, 'move-right')!);
    controller.press(view, start);
    controller.start(view, start);
    // The arrow is drawn outside the right face (y = 4.1); drag it 0.5 m further.
    const gizmo = registry.gizmo!;
    const handle = gizmo.handles.find((h) => h.name === 'move-right')!;
    const { centre, metres } = drawnAt(
      view.camera,
      SIZE,
      registry.floors.get(gizmo.floorId)!.group,
      handle,
    );
    const at = local(centre);
    expect(at.y).toBeGreaterThan(4.1);
    // Pressed at the middle of the arrow, which starts at its drawn point.
    const pressed = at.y + (HANDLE_GLYPH.arrow.length / 2) * metres;
    const to = input(screen({ x: at.x, y: pressed + 0.5, z: 1.25 }), { altKey: true });
    controller.end(view, to);
    const walls = Object.values(data().walls);
    expect(data().walls[top.id]?.a.y).toBeCloseTo(4.5, 6);
    expect(walls.find((w) => w.id !== top.id)?.a.y).toBeCloseTo(4.5, 6);
  });

  it.each([
    ['one face', false, false],
    ['Shift held at the start', true, false],
    ['the "Symmetrisk tjocklek" toggle on', false, true],
  ])('drags the right face plate outwards with %s', (label, shiftKey, symmetric) => {
    const { controller, view, screen, data, top, registry } = setup(
      ({ top }) => ({
        collection: 'walls',
        id: top,
      }),
      'thickness',
    );
    wallsStore.setState({ symmetric });
    const start = input(controller.handlePosition(view, 'face-right')!, { shiftKey });
    controller.press(view, start);
    controller.start(view, start);
    expect(gizmoStore.getState().active).toBe('face-right');
    const gizmo = registry.gizmo!;
    const handle = gizmo.handles.find((h) => h.name === 'face-right')!;
    const group = registry.floors.get(gizmo.floorId)!.group;
    const at = local(drawnAt(view.camera, SIZE, group, handle).centre);
    const to = input(screen({ x: at.x, y: at.y + 0.2, z: 1.25 }), { altKey: true });
    controller.end(view, to);
    const after = data().walls[top.id]!;
    const both = label !== 'one face';
    expect(after.thickness).toBeCloseTo(both ? 0.6 : 0.4, 6);
    // The left face stays at y = 3.9 unless both faces move.
    expect(after.a.y - after.thickness / 2).toBeCloseTo(both ? 3.7 : 3.9, 6);
    expect(modelStore.getState().past).toHaveLength(1);
    wallsStore.setState({ symmetric: false });
  });

  it('keeps a removed item removed when the drag ends', () => {
    const { controller, view, data, window, floorId, dragBy } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    const to = dragBy('top', { x: 0, y: 0, z: 0.2 });
    expect(gizmoStore.getState().preview).not.toBeNull();
    modelStore.getState().apply(removeSpaceItem(floorId, 'openings', window.id));
    expect(gizmoStore.getState().preview).toBeNull();
    controller.end(view, to);
    expect(data().openings[window.id]).toBeUndefined();
    expect(modelStore.getState().past).toHaveLength(1);
  });

  it('drops the drag when an undo removes the item, keeping the redo', () => {
    const { controller, view, data, window, floorId, dragBy } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    // Put back by an edit, so undo takes it away.
    modelStore.getState().apply(removeSpaceItem(floorId, 'openings', window.id));
    modelStore.getState().apply(putSpaceItem(floorId, 'openings', window));
    const to = dragBy('top', { x: 0, y: 0, z: 0.2 });
    modelStore.getState().undo();
    expect(gizmoStore.getState().preview).toBeNull();
    controller.end(view, to);
    expect(data().openings[window.id]).toBeUndefined();
    expect(modelStore.getState().past).toHaveLength(1);
    expect(modelStore.getState().future).toHaveLength(1);
  });

  it('recomputes the preview on new data and commits the drag on it', () => {
    const { controller, view, data, window, floorId, dragBy } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    const to = dragBy('top', { x: 0, y: 0, z: 0.2 });
    modelStore
      .getState()
      .apply(putSpaceItem(floorId, 'openings', { ...data().openings[window.id]!, width: 1.5 }));
    const preview = gizmoStore.getState().preview?.data.openings[window.id];
    expect(preview?.width).toBe(1.5);
    expect(preview?.height).toBeCloseTo(1.4, 6);
    controller.end(view, to);
    expect(data().openings[window.id]).toMatchObject({ width: 1.5, height: 1.4 });
    expect(modelStore.getState().past).toHaveLength(2);
  });

  it('drops the drag when the selection or the floor changes', () => {
    const { controller, view, data, window, floorId, dragBy } = setup(({ window }) => ({
      collection: 'openings',
      id: window,
    }));
    let to = dragBy('top', { x: 0, y: 0, z: 0.2 });
    editorStore.getState().select([]);
    expect(gizmoStore.getState().preview).toBeNull();
    controller.end(view, to);
    expect(modelStore.getState().past).toHaveLength(0);

    editorStore.getState().select([{ collection: 'openings', id: window.id }]);
    to = dragBy('top', { x: 0, y: 0, z: 0.2 });
    editorStore.getState().openFloor('elsewhere');
    expect(gizmoStore.getState().preview).toBeNull();
    expect(controller.holds(1)).toBe(false);
    controller.end(view, to);
    expect(data().openings[window.id]?.height).toBe(1.2);
    expect(modelStore.getState().past).toHaveLength(0);
    editorStore.getState().openFloor(floorId);
  });
});
