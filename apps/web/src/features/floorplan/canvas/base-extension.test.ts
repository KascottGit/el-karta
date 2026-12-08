import { ModelBuilder } from '../../../../../../packages/core/test/builder';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { editorStore } from '../editor-store';
import { selectTool } from './base-extension';
import { boxSelectStore } from './box-select-store';
import type { CanvasContext, CanvasPointer } from './extension';
import type { SelectionItem } from './selection';

const wall: SelectionItem = { collection: 'walls', id: crypto.randomUUID() };
const opening: SelectionItem = { collection: 'openings', id: crypto.randomUUID() };

const ctxHitting = (hit: SelectionItem | null): CanvasContext => ({
  floorId: crypto.randomUUID(),
  itemAt: () => hit,
  pxToWorld: (px) => px,
  zoomToFit: () => {},
  openFloor: () => {},
});

const tap = (extra: Partial<CanvasPointer> = {}): CanvasPointer => ({
  world: { x: 0, y: 0 },
  screen: { x: 0, y: 0 },
  kind: 'mouse',
  shiftKey: false,
  altKey: false,
  modKey: false,
  onHandle: false,
  ...extra,
});

const selection = () => editorStore.getState().selection;

beforeEach(() => {
  editorStore.getState().select([wall]);
});

describe('select tool', () => {
  it('selects what is tapped, and clears the selection on empty space', () => {
    selectTool.onTap!(tap(), ctxHitting(opening));
    expect(selection()).toEqual([opening]);
    selectTool.onTap!(tap(), ctxHitting(null));
    expect(selection()).toEqual([]);
  });

  it('toggles with Shift or Ctrl/Cmd and keeps the selection on empty space', () => {
    selectTool.onTap!(tap({ shiftKey: true }), ctxHitting(opening));
    expect(selection()).toEqual([wall, opening]);
    selectTool.onTap!(tap({ modKey: true }), ctxHitting(wall));
    expect(selection()).toEqual([opening]);
    selectTool.onTap!(tap({ shiftKey: true }), ctxHitting(null));
    expect(selection()).toEqual([opening]);
  });

  it('selects a node that is both selectable and a handle', () => {
    selectTool.onTap!(tap({ onHandle: true }), ctxHitting(opening));
    expect(selection()).toEqual([opening]);
  });

  it('keeps the selection when a bare handle is tapped', () => {
    selectTool.onTap!(tap({ onHandle: true }), ctxHitting(null));
    expect(selection()).toEqual([wall]);
  });
});

describe('select tool box', () => {
  const b = new ModelBuilder();
  const lights = [1, 2, 3].map((x) => b.device(0, 'light', { kind: 'floor', at: { x, y: 1 } }).id);
  const floorId = b.floors[0]!.id;
  const asItems = (...ids: string[]) => ids.map((id) => ({ collection: 'devices' as const, id }));
  const ctxOn = (hit: SelectionItem | null): CanvasContext => ({ ...ctxHitting(hit), floorId });
  const at = (x: number, y: number, extra: Partial<CanvasPointer> = {}) =>
    tap({ world: { x, y }, screen: { x: x * 100, y: y * 100 }, ...extra });
  const drag = (from: CanvasPointer, to: CanvasPointer, ctx = ctxOn(null)) => {
    const took = selectTool.onDragStart!(from, to, ctx);
    if (took) {
      selectTool.onDrag!(to, ctx);
      selectTool.onDragEnd!(to, ctx);
    }
    return took;
  };

  beforeEach(() => {
    modelStore.getState().load(b.build(), { discardUnsaved: true });
  });

  it('selects the devices in a mouse box, replacing the selection, and Shift adds them', () => {
    expect(drag(at(0.5, 0.5), at(2.5, 1.5))).toBe(true);
    expect(selection()).toEqual(asItems(lights[0]!, lights[1]!));
    expect(drag(at(2.5, 0.5, { shiftKey: true }), at(3.5, 1.5))).toBe(true);
    expect(selection()).toEqual(asItems(lights[0]!, lights[1]!, lights[2]!));
    expect(boxSelectStore.getState().box).toBeNull();
  });

  it('shows the box while it is dragged and drops it when cancelled', () => {
    const ctx = ctxOn(null);
    selectTool.onDragStart!(at(0, 0), at(1, 1), ctx);
    selectTool.onDrag!(at(2, 2), ctx);
    expect(boxSelectStore.getState().box).toEqual({
      start: { x: 0, y: 0 },
      end: { x: 2, y: 2 },
      add: false,
    });
    selectTool.onDragCancel!(ctx);
    expect(boxSelectStore.getState().box).toBeNull();
    expect(selection()).toEqual([wall]);
  });

  it('picks what the box touches when drawn right to left', () => {
    expect(drag(at(3.5, 1.5), at(1.5, 0.5))).toBe(true);
    expect(selection()).toEqual(asItems(lights[1]!, lights[2]!));
  });

  it('lets a finger pan unless the drag follows a long press on empty canvas', () => {
    const touch = { kind: 'touch' as const };
    expect(drag(at(0.5, 0.5, touch), at(2.5, 1.5, touch))).toBe(false);
    expect(selectTool.onLongPress!(at(0.5, 0.5, touch), ctxOn(null))).toBe(true);
    const after = { ...touch, afterLongPress: true as const };
    expect(drag(at(0.5, 0.5, after), at(2.5, 1.5, after))).toBe(true);
    // A finger's box adds to the selection.
    expect(selection()).toEqual([wall, ...asItems(lights[0]!, lights[1]!)]);
  });

  it('toggles the long-pressed item, and the drag after it pans', () => {
    const light = asItems(lights[0]!)[0]!;
    const touch = { kind: 'touch' as const };
    expect(selectTool.onLongPress!(at(1, 1, touch), ctxOn(light))).toBe(true);
    expect(selection()).toEqual([wall, light]);
    expect(selectTool.onLongPress!(at(1, 1, touch), ctxOn(wall))).toBe(true);
    expect(selection()).toEqual([light]);
    const after = { ...touch, afterLongPress: true as const };
    expect(drag(at(1, 1, after), at(3, 1, after), ctxOn(light))).toBe(false);
  });
});
