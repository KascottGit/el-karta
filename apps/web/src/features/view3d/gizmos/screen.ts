import type { Pt, Vec3 } from '@el-karta/core';
import { Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import { CAMERA_FOV } from '../camera';
import type { DrawnFrame } from '../geometry/stacking';
import { toThree } from '../meshes/merged';
import { glyphHit } from '@/features/floorplan/canvas/handle-layout';
import { HANDLE_LOOK } from '@/ui/theme/handles';
import { handlePx, plateSpan, type GizmoHandle, type ScreenHandle } from './handles';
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

const MIN_FORESHORTENING = 0.25;

/**
 * Metres along `dir` (a world unit vector) per screen pixel at `at`: seen at a slant a metre
 * along it is shorter on screen, so it takes more of them, at most 1 / `MIN_FORESHORTENING` times
 * as many as head-on.
 */
function alongPerPixel(camera: Camera, size: Size, at: Vector3, dir: Vector3): number {
  const step = pixelSize(camera, size, at);
  const a = toScreen(camera, size, at);
  const b = toScreen(camera, size, at.clone().addScaledVector(dir, step));
  const onScreen = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 1;
  return step / Math.max(onScreen, MIN_FORESHORTENING);
}

/**
 * Where a handle is drawn in world coordinates, and the metres per pixel it is sized by: its point,
 * pushed out to its `spread` and then moved out by its `outset`, both in screen pixels along their
 * direction.
 */
export function drawnAt(camera: Camera, size: Size, group: Object3D, h: GizmoHandle) {
  const centre = worldOf(group, h.at);
  const toWorld = (dir: Vec3) => new Vector3(...toThree(dir)).transformDirection(group.matrixWorld);
  if (h.spread) {
    const from = worldOf(group, h.spread.from);
    const dir = toWorld(h.spread.dir);
    const least = h.spread.px * alongPerPixel(camera, size, from, dir);
    if (centre.clone().sub(from).dot(dir) < least) centre.copy(from).addScaledVector(dir, least);
  }
  if (h.outset) {
    const dir = toWorld(h.outset.dir);
    centre.addScaledVector(dir, h.outset.px * alongPerPixel(camera, size, centre, dir));
  }
  return { centre, metres: pixelSize(camera, size, centre) };
}

/** Where an arrow points: out of the face it stands on, else the positive way along its axis. */
export const pointing = (h: GizmoHandle): Vec3 =>
  h.outset?.dir ?? (h.constraint.kind === 'axis' ? h.constraint.dir : { x: 0, y: 0, z: 1 });

/** The direction of a handle's grab segment in plan coordinates: an arrow's axis, a bar's face. */
function spanOf(h: GizmoHandle): Vec3 | null {
  if (h.constraint.kind !== 'axis') return null;
  const axis = glyphHit(h.action).axis;
  if (axis === 'dir') return h.constraint.dir;
  return axis === 'across' ? plateSpan(h.constraint.dir) : null;
}

/**
 * The handles as drawn on screen: each glyph's centre (an arrow is drawn from its point outwards,
 * the rest around it) and its grab capsule, as in 2D (`glyphHit`).
 */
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
    const hit = glyphHit(h.action);
    const span = spanOf(h);
    const dir = span ? new Vector3(...toThree(span)).transformDirection(group.matrixWorld) : null;
    if (HANDLE_LOOK[h.action].glyph === 'arrow') {
      const points = new Vector3(...toThree(pointing(h))).transformDirection(group.matrixWorld);
      centre.addScaledVector(points, (handlePx(h.action) / 2) * metres);
    }
    const half = dir ? dir.clone().multiplyScalar(hit.along * metres) : new Vector3();
    const at = toScreen(camera, size, centre);
    const from = toScreen(camera, size, centre.clone().sub(half));
    const to = toScreen(camera, size, centre.clone().add(half));
    return at && from && to
      ? [{ name: h.name, action: h.action, at, from, to, radius: hit.radius }]
      : [];
  });
}

const raycaster = new Raycaster();

/** The pointer ray at `(x, y)` canvas pixels, in the local plan coordinates of a floor drawn in `frame`. */
export function pointerRay(
  camera: Camera,
  size: Size,
  x: number,
  y: number,
  frame: DrawnFrame,
): Ray {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(new Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera);
  return planRay(raycaster.ray.origin, raycaster.ray.direction, frame);
}
