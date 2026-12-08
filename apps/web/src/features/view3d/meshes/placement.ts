import { Matrix4, Vector3, type Object3D } from 'three';
import { directionToDrawn, toDrawn, type DrawnFrame } from '../geometry/stacking';
import { toThree } from './merged';

const axis = (frame: DrawnFrame, x: number, y: number, z: number) =>
  new Vector3(...toThree(directionToDrawn(frame, { x, y, z })));

/**
 * The three.js matrix that draws a floor's local geometry in `frame`. Its columns are where the
 * frame puts the local axes, so the rotation is core's (`toBuilding`), and the axis swap of
 * `toThree` turns it into a proper rotation about three.js y.
 */
export function drawnMatrix(frame: DrawnFrame): Matrix4 {
  // Local three.js x, y, z are plan x, z, y.
  return new Matrix4()
    .makeBasis(axis(frame, 1, 0, 0), axis(frame, 0, 0, 1), axis(frame, 0, 1, 0))
    .setPosition(new Vector3(...toThree(toDrawn(frame, { x: 0, y: 0, z: 0 }))));
}

/** Sets a floor group's position and rotation so it draws its local geometry in `frame`. */
export function placeObject(object: Object3D, frame: DrawnFrame) {
  drawnMatrix(frame).decompose(object.position, object.quaternion, new Vector3());
  object.updateMatrix();
}
