import { OPENING_KINDS, type Id } from '@el-karta/core';
import { InstancedBufferAttribute, InstancedMesh, Mesh, type Object3D } from 'three';
import type { CanvasColors } from '@/ui/theme/tokens';
import { materials, type WallTint } from '../materials';
import { instanceTemplate, paintInstances, type DeviceInstances } from './devices';
import type { FloorMeshes } from './floor-meshes';
import { instancesTarget, mergedTarget } from './pick';

const instancesOf = new WeakMap<Object3D, DeviceInstances>();
const wallMeshes = new WeakSet<Object3D>();

function instancedMesh(floorId: Id, instances: DeviceInstances): InstancedMesh {
  const mesh = new InstancedMesh(
    instanceTemplate(instances.shape).geometry,
    materials().device,
    instances.ids.length,
  );
  mesh.instanceMatrix.array.set(instances.matrices);
  mesh.instanceColor = new InstancedBufferAttribute(instances.colors, 3);
  mesh.computeBoundingSphere();
  mesh.userData['pick'] = instancesTarget(floorId, instances);
  instancesOf.set(mesh, instances);
  return mesh;
}

/**
 * The three.js objects of a floor's meshes, each pickable: walls, openings and slabs as one mesh
 * each, and one instanced mesh per device shape. They share the floor's geometry, so making them
 * is cheap.
 */
export function floorObjects(meshes: FloorMeshes): Object3D[] {
  const { wall, slab, opening } = materials();
  const walls = new Mesh(meshes.walls.geometry, wall);
  walls.userData['pick'] = mergedTarget(meshes.floorId, 'walls', meshes.walls);
  wallMeshes.add(walls);
  const openings = new Mesh(
    meshes.openings.geometry,
    OPENING_KINDS.map((kind) => opening[kind]),
  );
  openings.userData['pick'] = mergedTarget(meshes.floorId, 'openings', meshes.openings);
  const slabs = new Mesh(meshes.slabs.geometry, slab);
  slabs.userData['pick'] = mergedTarget(meshes.floorId, 'rooms', meshes.slabs);
  return [walls, openings, slabs, ...meshes.devices.map((d) => instancedMesh(meshes.floorId, d))];
}

/**
 * Colours the device instances of a floor's objects for a theme. Only their colour buffers change:
 * the geometry and the mesh cache stay as they are.
 */
export function paintFloorObjects(objects: readonly Object3D[], c: CanvasColors) {
  for (const o of objects) {
    const instances = instancesOf.get(o);
    if (!instances || !(o instanceof InstancedMesh) || !o.instanceColor) continue;
    paintInstances(instances, c);
    o.instanceColor.needsUpdate = true;
  }
}

/** The tint a floor's walls are drawn in, null when plain. */
export function wallTintOf(objects: readonly Object3D[]): WallTint | null {
  const { alignedWall } = materials();
  const walls = objects.find((o) => wallMeshes.has(o));
  if (!(walls instanceof Mesh)) return null;
  if (walls.material === alignedWall.floor) return 'floor';
  return walls.material === alignedWall.reference ? 'reference' : null;
}

/** Draws a floor's walls in a tint, or plainly for null, by swapping their shared material. */
export function tintWalls(objects: readonly Object3D[], tint: WallTint | null) {
  const { wall, alignedWall } = materials();
  for (const o of objects)
    if (wallMeshes.has(o) && o instanceof Mesh) o.material = tint ? alignedWall[tint] : wall;
}
