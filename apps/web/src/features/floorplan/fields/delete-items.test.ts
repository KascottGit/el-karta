import { generateProject } from '@el-karta/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { editorStore } from '../editor-store';
import { deleteItems } from './delete-items';

const model = generateProject('small');
const floor = Object.values(model.floors).find(
  (f) =>
    Object.keys(f.data.walls).length > 1 &&
    Object.keys(f.data.rooms).length > 0 &&
    Object.keys(f.data.openings).length > 0,
)!;
const [first, second] = Object.values(floor.data.walls);
const room = Object.values(floor.data.rooms)[0]!;
const floorData = () => modelStore.getState().model!.floors[floor.id]!.data;

beforeEach(() => {
  modelStore.getState().load(model, { discardUnsaved: true });
  editorStore.getState().openFloor(floor.id);
});

describe('deleteItems', () => {
  it('removes the items in one undoable edit and keeps the rest of the selection', () => {
    const walls = [
      { collection: 'walls' as const, id: first!.id },
      { collection: 'walls' as const, id: second!.id },
    ];
    const other = { collection: 'rooms' as const, id: room.id };
    editorStore.getState().select([...walls, other]);

    deleteItems(floor.id, walls);
    expect(floorData().walls[first!.id]).toBeUndefined();
    expect(floorData().walls[second!.id]).toBeUndefined();
    expect(floorData().rooms[room.id]).toBeDefined();
    expect(editorStore.getState().selection).toEqual([other]);

    modelStore.getState().undo();
    expect(floorData().walls[first!.id]).toEqual(first);
    expect(floorData().walls[second!.id]).toEqual(second);
  });

  it('removes a wall’s openings with it, as the Delete key does', () => {
    const opening = Object.values(floor.data.openings)[0]!;
    deleteItems(floor.id, [{ collection: 'walls', id: opening.wallId }]);
    expect(floorData().openings[opening.id]).toBeUndefined();
  });
});
