import type { Pt, Vec3 } from '@el-karta/core';
import { Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import { CAMERA_FOV } from '../camera';
import { toThree } from '../meshes/merged';
import { HANDLE_PX, plateSpan, type GizmoHandle, type ScreenHandle } from './handles';
import { metresPerPixel, planRay, type Ray } from './ray';

export interface Size {
  width: number;
  height: number;
}

/** A floor-local plan point in three.js world coordinates, on the floor drawn by `group`. */
export const worldOf = (group: Object3D, at: Vec3) =>
  new Vector3(...toThree(at)).applyMatrix4(group.matrixWorld);

/** Metres per CSS pixel at a world point, so a handle there can keep its size on screen. */
export function pixelSize(camera: Camera, size: Size, world: Vector3): number {
  const depth = -world.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const fov = 'fov' in camera && typeof camera.fov === 'number' ? camera.fov : CAMERA_FOV;
  return metresPerPixel(Math.max(depth, 1e-3), fov, size.height);
}

/** A world point in canvas CSS pixels, or null when it is behind the camera. */
export function toScreen(camera: Camera, size: Size, world: Vector3): Pt | null {
  const ndc = world.clone().project(camera);
  if (ndc.z > 1) return null;
  return { x: ((ndc.x + 1) / 2) * size.width, y: ((1 - ndc.y) / 2) * size.height };
}

/**
 * Where a handle is drawn in world coordinates, and the metres per pixel it is sized by: its point,
 * moved out by its `outset` in pixels at that point.
 */
export function drawnAt(camera: Camera, size: Size, group: Object3D, h: GizmoHandle) {
  const centre = worldOf(group, h.at);
  const metres = pixelSize(camera, size, centre);
  if (h.outset) {
    const dir = new Vector3(...toThree(h.outset.dir)).transformDirection(group.matrixWorld);
    centre.addScaledVector(dir, h.outset.px * metres);
  }
  return { centre, metres };
}

/** Half a handle's grab segment in plan coordinates, in pixels: an arrow's shaft, a plate's width. */
function halfSpan(h: GizmoHandle): Vec3 | null {
  if (h.constraint.kind !== 'axis') return null;
  if (h.shape === 'arrow') return h.constraint.dir;
  return h.shape === 'plate' ? plateSpan(h.constraint.dir) : null;
}

/** The handles as drawn on screen; an arrow as its shaft, a plate as its width, else its centre. */
export function screenHandles(
  camera: Camera,
  size: Size,
  group: Object3D,
  handles: readonly GizmoHandle[],
): ScreenHandle[] {
  camera.updateMatrixWorld();
  group.updateWorldMatrix(true, false);
  return handles.flatMap((h) => {
    const { centre, metres } = drawnAt(camera, size, group, h);
    const span = halfSpan(h);
    const half = span
      ? new Vector3(...toThree(span)).multiplyScalar((HANDLE_PX[h.shape] / 2) * metres)
      : new Vector3();
    const at = toScreen(camera, size, centre);
    const from = toScreen(camera, size, centre.clone().sub(half));
    const to = toScreen(camera, size, centre.clone().add(half));
    return at && from && to ? [{ name: h.name, shape: h.shape, at, from, to }] : [];
  });
}

const raycaster = new Raycaster();

/** The pointer ray at `(x, y)` canvas pixels, in plan coordinates of a floor drawn at `base`. */
export function pointerRay(camera: Camera, size: Size, x: number, y: number, base: number): Ray {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(new Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera);
  return planRay(raycaster.ray.origin, raycaster.ray.direction, base);
}
