import { buildGraph, generateProject } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { linkedOf } from '@/features/linked/use-linked';
import { fastest } from '../fastest';
import { floorMeshes } from './floor-meshes';
import { highlightGeometry, linkHighlights } from './highlight';

describe('3D mesh performance', () => {
  // Measured at about 80 ms for the ten floors (30,480 wall triangles), validation included.
  it('builds the meshes of every floor of the large synthetic project within 400 ms', () => {
    Object.values(generateProject('small').floors).forEach(floorMeshes);
    let triangles = 0;
    // Fresh floors each run, since meshes are cached per floor data.
    const elapsed = fastest(
      3,
      () => Object.values(generateProject('large').floors),
      (floors) => {
        triangles = floors.map(floorMeshes).reduce((n, m) => n + m.walls.itemOf.length, 0);
      },
    );
    expect(triangles).toBeGreaterThan(20_000);
    expect(elapsed).toBeLessThan(400);
  });

  it('highlights a selection on the busiest floor within a frame', () => {
    const floor = Object.values(generateProject('large', 2).floors)[0]!;
    const meshes = floorMeshes(floor);
    const selection = [
      ...Object.keys(floor.data.walls).slice(0, 20),
      ...Object.keys(floor.data.rooms).slice(0, 5),
    ].map((id) => ({ collection: id in floor.data.walls ? 'walls' : 'rooms', id }) as const);
    const devices = meshes.devices.flatMap((g) => g.ids.slice(0, 10));
    const items = [...selection, ...devices.map((id) => ({ collection: 'devices' as const, id }))];
    let count = 0;
    const elapsed = fastest(
      3,
      () => items,
      (picked) => {
        const h = highlightGeometry(meshes, picked);
        count = h?.items.length ?? 0;
        h?.geometry.dispose();
      },
    );
    expect(elapsed).toBeLessThan(16);
    expect(count).toBe(selection.length + devices.length);
  });

  // Measured at about 20 ms for 7,260 devices on ten floors.
  it('highlights the main panel’s linked set on every floor within 50 ms', () => {
    const model = generateProject('large');
    const main = Object.values(model.floors)
      .flatMap((f) => Object.values(f.data.devices))
      .find((d) => d.type === 'main_panel')!;
    const { byFloor } = linkedOf(model, buildGraph(model), main.id)!;
    const meshes = new Map([...byFloor.keys()].map((id) => [id, floorMeshes(model.floors[id]!)]));
    let count = 0;
    const elapsed = fastest(
      3,
      () => byFloor,
      (floors) => {
        count = 0;
        for (const [floorId, links] of floors) {
          for (const h of linkHighlights(meshes.get(floorId)!, links)) {
            count += h.ids.length;
            h.geometry.dispose();
          }
        }
      },
    );
    expect(byFloor.size).toBeGreaterThan(1);
    expect(count).toBeGreaterThan(100);
    expect(elapsed).toBeLessThan(50);
  });
});
