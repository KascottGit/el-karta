import {
  applyEdit,
  buildGraph,
  generateProject,
  putSpaceItem,
  setFloorElevation,
  setFloorFrame,
  type Model,
} from '@el-karta/core';
import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { linkedOf } from '@/features/linked/use-linked';
import { canvasColorsFor } from '@/ui/theme/tokens';
import { buildCounts, floorMeshes } from './floor-meshes';
import { paintInstances } from './devices';
import { highlightGeometry, linkHighlights } from './highlight';

const buildsOf = (model: Model) => {
  const counts = buildCounts();
  return Object.keys(model.floors).map((id) => counts[id] ?? 0);
};

describe('floorMeshes', () => {
  it('builds each floor once, and after an edit rebuilds only the edited floor', () => {
    const model = generateProject('medium', 11);
    const floors = Object.values(model.floors);
    for (const floor of floors) floorMeshes(floor);
    for (const floor of floors) floorMeshes(floor);
    const before = buildsOf(model);
    expect(before.every((n) => n === 1)).toBe(true);

    const edited = floors[2]!;
    const wall = Object.values(edited.data.walls)[0]!;
    const next = applyEdit(
      model,
      putSpaceItem(edited.id, 'walls', { ...wall, height: (wall.height ?? 2.5) + 0.5 }),
    ).model;
    for (const floor of Object.values(next.floors)) floorMeshes(floor);
    expect(buildsOf(next)).toEqual(before.map((n, i) => (i === 2 ? n + 1 : n)));
  });

  it('is not rebuilt when only the floor’s placement changes', () => {
    const model = generateProject('small', 14);
    const floor = Object.values(model.floors)[1]!;
    const meshes = floorMeshes(floor);
    const built = buildCounts()[floor.id];
    let next = model;
    for (const frame of [{ offset: { x: 3, y: -2 }, rotation: 12.5 }, null]) {
      next = applyEdit(next, setFloorFrame(floor.id, frame)).model;
      expect(next.floors[floor.id]!.data).not.toBe(floor.data);
      expect(floorMeshes(next.floors[floor.id]!)).toBe(meshes);
    }
    expect(buildCounts()[floor.id]).toBe(built);

    const elevated = applyEdit(next, setFloorElevation(floor.id, 9)).model;
    expect(floorMeshes(elevated.floors[floor.id]!)).not.toBe(meshes);
  });

  it('is not rebuilt by highlighting a selection', () => {
    const model = generateProject('small', 12);
    const floor = Object.values(model.floors)[0]!;
    const meshes = floorMeshes(floor);
    const built = buildCounts()[floor.id];
    const wallId = Object.keys(floor.data.walls)[0]!;
    const roomId = Object.keys(floor.data.rooms)[0]!;
    const deviceId = meshes.devices[0]!.ids[0]!;
    const openingId = Object.keys(floor.data.openings)[0]!;
    const highlight = highlightGeometry(meshes, [
      { collection: 'walls', id: wallId },
      { collection: 'openings', id: openingId },
      { collection: 'rooms', id: roomId },
      { collection: 'devices', id: deviceId },
    ]);
    expect(highlight?.items).toHaveLength(4);
    expect(floorMeshes(floor)).toBe(meshes);
    expect(buildCounts()[floor.id]).toBe(built);
  });

  it('is not rebuilt, nor are its device instances, by highlighting a linked set', () => {
    const model = generateProject('medium', 15);
    const graph = buildGraph(model);
    const floors = Object.values(model.floors);
    const before = new Map(floors.map((f) => [f.id, floorMeshes(f)]));
    const instances = new Map(floors.map((f) => [f.id, before.get(f.id)!.devices]));
    const builds = buildsOf(model);
    const linked = floors
      .flatMap((f) => Object.values(f.data.devices))
      .filter((d) => d.type === 'outlet')
      .map((d) => linkedOf(model, graph, d.id))
      .find((l) => l && l.byFloor.size > 1)!;
    expect(linked).toBeTruthy();

    let drawn = 0;
    for (const [floorId, links] of linked.byFloor) {
      const meshes = floorMeshes(model.floors[floorId]!);
      for (const h of linkHighlights(meshes, links)) drawn += h.ids.length;
      expect(meshes).toBe(before.get(floorId));
      expect(meshes.devices).toBe(instances.get(floorId));
    }
    expect(drawn).toBeGreaterThan(1);
    expect(buildsOf(model)).toEqual(builds);
  });

  it('colours a device by its worst issue, like the 2D layer', () => {
    const model = generateProject('small', 13);
    const floor = Object.values(model.floors)[0]!;
    const device = Object.values(floor.data.devices).find((d) => d.placement.kind === 'wall')!;
    const broken = applyEdit(model, (draft) => {
      const d = draft.floors[floor.id]!.data.devices[device.id]!;
      if (d.placement.kind === 'wall') d.placement.offset = 1000;
    }).model;
    const meshes = floorMeshes(broken.floors[floor.id]!);
    const group = meshes.devices.find((g) => g.ids.includes(device.id))!;
    const i = group.ids.indexOf(device.id);
    expect(group.tints[i]).toBe('warning');
    paintInstances(group, canvasColorsFor('light'));
    const expected = new Color(canvasColorsFor('light').issue.warning).toArray();
    const actual = [...group.colors.slice(i * 3, i * 3 + 3)];
    actual.forEach((v, k) => {
      expect(v).toBeCloseTo(expected[k]!, 5);
    });
  });
});
