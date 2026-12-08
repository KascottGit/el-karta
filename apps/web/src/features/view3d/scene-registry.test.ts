import type { FloorRecord } from '@el-karta/core';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { projectWith } from '@/features/floorplan/walls/test-fixtures';
import { FloorFixture, pt } from './geometry/test-fixtures';
import { drawnFrame, toDrawn, type DrawnFrame } from './geometry/stacking';
import { floorMeshes } from './meshes/floor-meshes';
import { toThree } from './meshes/merged';
import { placeObject } from './meshes/placement';
import { materials } from './materials';
import { floorObjects } from './meshes/objects';
import { SceneRegistry } from './scene-registry';

const SIZE = { width: 800, height: 600 };

const FRAMES = [
  drawnFrame(undefined, 0),
  drawnFrame(undefined, 7.5),
  drawnFrame({ offset: { x: 12, y: -5 }, rotation: 37 }, 2.8),
  drawnFrame({ offset: { x: -3, y: 8 }, rotation: -120 }, 0),
];

/** A 6 × 4 m room closed by a wall along its south side (plan y = 4), with two outlets. */
function scene(frame: DrawnFrame = drawnFrame(undefined, 0)) {
  const fixture = new FloorFixture(2.5);
  const south = fixture.wall(pt(0, 4), pt(6, 4), { thickness: 0.2 });
  const room = fixture.room([pt(0, 0), pt(6, 0), pt(6, 4), pt(0, 4)]);
  const window = fixture.opening(south.id, 'window', 0.5, 1, 1.2, 0.9);
  const door = fixture.opening(south.id, 'door', 1.8, 0.9, 2.1);
  const passage = fixture.opening(south.id, 'passage', 4.5, 1, 2.1);
  // Left of a → b (+x) is plan -y: the inside of the room, hidden behind the wall from the south.
  const inside = fixture.device({
    kind: 'wall',
    wallId: south.id,
    offset: 3,
    height: 0.3,
    side: 'left',
  });
  const outside = fixture.device({
    kind: 'wall',
    wallId: south.id,
    offset: 3,
    height: 1.2,
    side: 'right',
  });
  const { model, floorId } = projectWith();
  const floor: FloorRecord = { ...model.floors[floorId]!, data: fixture.data };

  const meshes = floorMeshes(floor);
  const group = new Group();
  placeObject(group, frame);
  const pickables = floorObjects(meshes);
  group.add(...pickables);
  const registry = new SceneRegistry();
  registry.floors.set(floorId, { group, frame, meshes, pickables });

  // South of the room and above it, looking north over the wall, in the floor's own plan.
  const world = (x: number, y: number, z: number) =>
    new Vector3(...toThree(toDrawn(frame, { x, y, z })));
  const camera = new PerspectiveCamera(50, SIZE.width / SIZE.height, 0.1, 100);
  camera.position.copy(world(3, 10, 14));
  camera.lookAt(world(3, 2, 0.5));
  camera.updateMatrixWorld();
  const item = (collection: 'walls' | 'openings' | 'rooms' | 'devices', id: string) => ({
    floorId,
    collection,
    id,
  });
  return { registry, camera, item, south, room, inside, outside, window, door, passage };
}

describe('SceneRegistry', () => {
  it('finds a point on each visible item where a tap picks it', () => {
    for (const frame of FRAMES) {
      const { registry, camera, item, south, room, outside } = scene(frame);
      for (const target of [
        item('walls', south.id),
        item('rooms', room.id),
        item('devices', outside.id),
      ]) {
        const at = registry.screenPosition(camera, SIZE, target);
        expect(at, target.collection).not.toBeNull();
        expect(registry.pick(camera, SIZE, at!.x, at!.y)).toEqual(target);
      }
    }
  });

  it('picks a window, a door and a passage, though the passage is not drawn', () => {
    expect(materials().opening.passage.visible).toBe(false);
    const { registry, camera, item, window, door, passage } = scene();
    for (const opening of [window, door, passage]) {
      const target = item('openings', opening.id);
      const at = registry.screenPosition(camera, SIZE, target);
      expect(at, opening.kind).not.toBeNull();
      expect(registry.pick(camera, SIZE, at!.x, at!.y)).toEqual(target);
    }
  });

  it('has no point for an item covered by another', () => {
    for (const frame of FRAMES) {
      const { registry, camera, item, inside } = scene(frame);
      expect(registry.screenPosition(camera, SIZE, item('devices', inside.id))).toBeNull();
    }
  });

  it('picks a placed floor where it is drawn, not where its plan coordinates would be', () => {
    const frame = drawnFrame({ offset: { x: 12, y: -5 }, rotation: 37 }, 0);
    const { registry, camera, item, south } = scene(frame);
    const at = registry.screenPosition(camera, SIZE, item('walls', south.id))!;
    const hit = registry.pick(camera, SIZE, at.x, at.y);
    expect(hit).toEqual(item('walls', south.id));
    // The same wall left at the plan origin would be far out of this camera's view.
    const unplaced = scene(drawnFrame(undefined, 0));
    unplaced.camera.copy(camera);
    unplaced.camera.updateMatrixWorld();
    expect(unplaced.registry.pick(unplaced.camera, SIZE, at.x, at.y)).toBeNull();
  });

  it('picks nothing in empty space', () => {
    const { registry, camera } = scene();
    expect(registry.pick(camera, SIZE, 2, 2)).toBeNull();
  });
});
