import { Color, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { DeviceBox, DeviceMarker } from '../geometry/types';
import { canvasColorsFor } from '@/ui/theme/tokens';
import { deviceInstances, instanceTemplate, paintInstances } from './devices';

const furniture: DeviceBox = {
  kind: 'box',
  deviceId: 'desk',
  center: { x: 5, y: 3, z: 0.375 },
  size: { x: 1.6, y: 0.8, z: 0.75 },
  rotation: Math.PI / 2,
  tone: 'furnishing',
  flagged: false,
};

const outlet: DeviceMarker = {
  kind: 'marker',
  deviceId: 'outlet',
  position: { x: 1, y: 0.1, z: 0.3 },
  facing: { x: 0, y: 1, z: 0 },
  shape: 'circle',
  tone: 'outlet',
  flagged: false,
};

const matrixOf = (matrices: Float32Array, i: number) => new Matrix4().fromArray(matrices, i * 16);

describe('deviceInstances', () => {
  it('groups devices by shape with their ids and tints', () => {
    const groups = deviceInstances([furniture, outlet, { ...outlet, deviceId: 'o2' }], (t) =>
      t.deviceId === 'o2' ? 'error' : t.tone,
    );
    expect(groups.map((g) => [g.shape, g.ids, g.tints])).toEqual([
      ['box', ['desk'], ['furnishing']],
      ['circle', ['outlet', 'o2'], ['outlet', 'error']],
    ]);
  });

  it('paints the instances for a theme in place', () => {
    const [circles] = deviceInstances([outlet, { ...outlet, deviceId: 'o2' }], (t) =>
      t.deviceId === 'o2' ? 'error' : t.tone,
    );
    const buffer = circles!.colors;
    for (const theme of ['light', 'dark'] as const) {
      const c = canvasColorsFor(theme);
      paintInstances(circles!, c);
      expect(circles!.colors).toBe(buffer);
      const expected = [c.device.outlet, c.issue.error].flatMap((hex) => new Color(hex).toArray());
      [...buffer].forEach((v, k) => {
        expect(v).toBeCloseTo(expected[k]!, 5);
      });
    }
  });

  it('turns furniture the same way as the plan: its width along plan y after a quarter turn', () => {
    const [box] = deviceInstances([furniture], (t) => t.tone);
    const m = matrixOf(box!.matrices, 0);
    // The unit box's +x end (its width) and +z end (its depth) in three.js coordinates.
    const end = new Vector3(0.5, 0, 0).applyMatrix4(m);
    const side = new Vector3(0, 0, 0.5).applyMatrix4(m);
    const top = new Vector3(0, 0.5, 0).applyMatrix4(m);
    // Plan (5, 3 + 0.8) → three.js (5, _, 3.8): plan +x turned towards plan +y.
    expect([end.x, end.z]).toEqual([expect.closeTo(5), expect.closeTo(3.8)]);
    expect([side.x, side.z]).toEqual([expect.closeTo(4.6), expect.closeTo(3)]);
    expect(top.y).toBeCloseTo(0.75);
  });

  it('stands a marker on the surface it faces out of', () => {
    const [circle] = deviceInstances([outlet], (t) => t.tone);
    const m = matrixOf(circle!.matrices, 0);
    const center = new Vector3().applyMatrix4(m);
    const front = new Vector3(0, instanceTemplate('circle').depth / 2, 0).applyMatrix4(m);
    // Facing plan +y is three.js +z; the back of the marker touches the wall face at plan y 0.1.
    expect([center.x, center.y]).toEqual([expect.closeTo(1), expect.closeTo(0.3)]);
    expect(center.z).toBeCloseTo(0.1 + instanceTemplate('circle').depth / 2);
    expect(front.z - center.z).toBeCloseTo(instanceTemplate('circle').depth / 2);
  });
});
