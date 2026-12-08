import { generateProject } from '@el-karta/core';
import { InstancedMesh } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { canvasColorsFor } from '@/ui/theme/tokens';
import { materials, paintMaterials } from './materials';
import { buildCounts, floorMeshes } from './meshes/floor-meshes';
import { floorObjects, paintFloorObjects } from './meshes/objects';

const light = canvasColorsFor('light');
const dark = canvasColorsFor('dark');
const hex = (c: { getHexString(): string }) => `#${c.getHexString()}`;

describe('a theme change in 3D', () => {
  afterEach(() => {
    paintMaterials(light);
  });

  it('recolours the shared materials in place', () => {
    const before = materials();
    const { wall, slab, highlight } = before;
    expect(hex(wall.color)).toBe(light.scene.wall);
    expect(hex(before.alignedWall.floor.color)).toBe(light.align.floor);

    paintMaterials(dark);
    expect(materials()).toBe(before);
    expect(materials().wall).toBe(wall);
    expect(hex(wall.color)).toBe(dark.scene.wall);
    expect(hex(slab.color)).toBe(dark.scene.slab);
    expect(hex(highlight.color)).toBe(dark.selection.stroke);
    expect(hex(before.opening.door.color)).toBe(dark.scene.door);
    expect(hex(before.alignedWall.floor.color)).toBe(dark.align.floor);
    expect(hex(before.alignedWall.reference.color)).toBe(dark.align.reference);
    expect(hex(before.link.path.color)).toBe(dark.link.path);
    expect(hex(before.link.circuit.color)).toBe(dark.link.circuit);
    expect(hex(before.link.control.color)).toBe(dark.link.control);
  });

  it('repaints device instances without rebuilding the floor', () => {
    const floor = Object.values(generateProject('small', 21).floors)[0]!;
    const meshes = floorMeshes(floor);
    const builds = buildCounts()[floor.id];
    const objects = floorObjects(meshes);
    const instanced = objects.filter((o): o is InstancedMesh => o instanceof InstancedMesh);
    expect(instanced.length).toBeGreaterThan(0);

    paintFloorObjects(objects, light);
    const lightColours = instanced.map((m) => [...m.instanceColor!.array]);
    const versions = instanced.map((m) => m.instanceColor!.version);
    paintFloorObjects(objects, dark);

    expect(instanced.map((m) => [...m.instanceColor!.array])).not.toEqual(lightColours);
    instanced.forEach((m, i) => {
      expect(m.instanceColor!.version).toBeGreaterThan(versions[i]!);
    });
    expect(floorMeshes(floor)).toBe(meshes);
    expect(buildCounts()[floor.id]).toBe(builds);
  });
});
