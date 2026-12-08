import type { Device, FloorData, Pt, Room } from '@el-karta/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { setMouseScreen } from '@/features/floorplan/canvas/mouse-position';
import { editorStore } from '@/features/floorplan/editor-store';
import { pointer, projectWith, pt, testCtx, wall } from '@/features/floorplan/walls/test-fixtures';
import { modelStore } from '@/model/store';
import { copySelection, pasteAtPointerOrStart, planPaste } from './clipboard-actions';
import { clipboardStore, setClipboard, setClipboardNotice } from './clipboard-store';
import { devicesExtension } from './extension';
import { pasteTool } from './paste-tool';

const top = wall(pt(0, 0), pt(6, 0), 0.2, 'top');
const bottom = wall(pt(0, 5), pt(6, 5), 0.2, 'bottom');
const square = (side: number): Pt[] => [pt(0, 0), pt(side, 0), pt(side, side), pt(0, side)];
const room: Room = {
  id: 'hall',
  name: 'Hall',
  type: 'other',
  polygon: square(6),
  provenance: { status: 'manual' },
};
const floor: Pick<FloorData, 'walls' | 'rooms'> = { walls: { top, bottom }, rooms: { hall: room } };

const outletAt = (id: string, offset: number): Device => ({
  id,
  domain: 'power',
  type: 'outlet',
  label: id,
  placement: { kind: 'wall', wallId: 'top', offset, side: 'right', height: 0.4 },
  props: {},
  ports: [{ id: `${id}-p`, domain: 'power', kind: 'power-in' }],
  provenance: { status: 'manual' },
});
const sites = (copies: { device: Device }[]) => copies.map((c) => c.device.placement);
const REACH = 0.3;
const mouseAt = (p: Pt) => {
  editorStore.getState().setViewport({ x: 0, y: 0, scale: 1 });
  setMouseScreen(p);
};
const ids = () => {
  let n = 0;
  return () => `n${n++}`;
};

describe('planPaste', () => {
  it('keeps the layout around the set centre and lands wall devices on the nearest wall', () => {
    const originals = [outletAt('a', 1), outletAt('b', 3)];
    const { copies, skipped } = planPaste(floor, floor, originals, pt(3, 4.9), REACH, ids());
    expect(skipped).toBe(0);
    expect(copies.map((c) => c.from)).toEqual(['a', 'b']);
    const offsets = sites(copies).map((p) => p.kind === 'wall' && [p.wallId, p.offset]);
    expect(offsets).toEqual([
      ['bottom', 2],
      ['bottom', 4],
    ]);
  });

  it('skips wall devices with no wall in reach and counts them', () => {
    const originals = [outletAt('a', 1), outletAt('b', 3)];
    const { copies, skipped } = planPaste(floor, floor, originals, pt(3, 2.5), REACH, ids());
    expect(copies).toEqual([]);
    expect(skipped).toBe(2);
  });

  it('keeps only the copies that fit when the set straddles an end', () => {
    const originals = [outletAt('a', 1), outletAt('b', 5)];
    const { copies, skipped } = planPaste(floor, floor, originals, pt(5, 0.1), REACH, ids());
    expect(copies).toHaveLength(1);
    expect(skipped).toBe(1);
  });

  it('pastes ceiling and floor devices at their offsets', () => {
    const light: Device = {
      ...outletAt('l', 0),
      type: 'ceiling_light',
      placement: { kind: 'ceiling', roomId: 'hall', at: pt(1, 1) },
    };
    const table: Device = {
      ...outletAt('t', 0),
      type: 'table',
      placement: { kind: 'floor', at: pt(2, 1), rotation: 0.5, size: { x: 1, y: 1, z: 1 } },
    };
    const { copies } = planPaste(floor, floor, [light, table], pt(4, 4), REACH, ids());
    expect(sites(copies)).toEqual([
      { kind: 'ceiling', roomId: 'hall', at: pt(3.5, 4) },
      { kind: 'floor', at: pt(4.5, 4), rotation: 0.5, size: { x: 1, y: 1, z: 1 } },
    ]);
  });
});

describe('copy and paste', () => {
  let floorId = '';
  let otherId = '';
  const devices = (id = floorId) =>
    Object.values(modelStore.getState().model!.floors[id]!.data.devices);
  const offsets = (id: string) =>
    devices(id)
      .map((d) => (d.placement.kind === 'wall' ? d.placement.offset : -1))
      .sort();

  beforeEach(() => {
    const project = projectWith([top]);
    floorId = project.floorId;
    otherId = project.otherFloorId;
    const first = project.model.floors[floorId]!;
    first.data.devices = {};
    project.model.floors[otherId]!.data.devices = {};
    for (const d of [outletAt('a', 1), outletAt('b', 2), outletAt('c', 3)]) {
      first.data.devices[d.id] = d;
    }
    project.model.floors[otherId]!.data.walls = { top };
    modelStore.getState().load(project.model, { discardUnsaved: true });
    editorStore.getState().openFloor(floorId);
    setClipboard(null);
    setClipboardNotice(null);
    setMouseScreen(null);
  });

  const selectAll = () => {
    editorStore
      .getState()
      .select(['a', 'b', 'c'].map((id) => ({ collection: 'devices' as const, id })));
  };

  it('pastes on another floor as one undo step and selects the copies', () => {
    selectAll();
    copySelection(floorId);
    expect(clipboardStore.getState().clipboard).toEqual({ floorId, ids: ['a', 'b', 'c'] });
    editorStore.getState().openFloor(otherId);
    mouseAt(pt(3, 0.1));
    pasteAtPointerOrStart(testCtx(otherId));
    expect(devices(floorId)).toHaveLength(3);
    expect(offsets(otherId)).toEqual([2, 3, 4]);
    const selected = editorStore.getState().selection.map((s) => s.id);
    expect(selected.sort()).toEqual(
      devices(otherId)
        .map((d) => d.id)
        .sort(),
    );
    modelStore.getState().undo();
    expect(devices(otherId)).toHaveLength(0);
  });

  it('starts the paste tool when the mouse is not over the canvas; a tap places once', () => {
    selectAll();
    copySelection(floorId);
    pasteAtPointerOrStart(testCtx(floorId));
    expect(editorStore.getState().tool).toBe('paste');
    expect(devices()).toHaveLength(3);
    pasteTool.onTap!(pointer(pt(3, 0.05)), testCtx(floorId));
    expect(devices()).toHaveLength(6);
    expect(editorStore.getState().tool).toBe('select');
  });

  it('Escape ends the paste tool without pasting', () => {
    selectAll();
    copySelection(floorId);
    editorStore.getState().setTool('paste');
    expect(pasteTool.onKeyDown!({ key: 'Escape' } as KeyboardEvent, testCtx(floorId))).toBe(true);
    expect(editorStore.getState().tool).toBe('select');
    expect(devices()).toHaveLength(3);
  });

  it('says how many were skipped, and stores nothing when none fit', () => {
    selectAll();
    copySelection(floorId);
    mouseAt(pt(3, 2.5));
    pasteAtPointerOrStart(testCtx(floorId));
    expect(devices()).toHaveLength(3);
    expect(clipboardStore.getState().notice).toMatchObject({ kind: 'skipped', count: 3 });
  });

  it('leaves out originals deleted since the copy', () => {
    selectAll();
    copySelection(floorId);
    modelStore.getState().apply((draft) => {
      delete draft.floors[floorId]!.data.devices['a'];
    });
    mouseAt(pt(3, 0.1));
    pasteAtPointerOrStart(testCtx(floorId));
    expect(devices()).toHaveLength(4);
    expect(clipboardStore.getState().notice).toMatchObject({ kind: 'skipped', count: 1 });
  });

  it('registers copy and paste on Ctrl/Cmd + C and V, enabled when they can act', () => {
    const [copy, paste] = devicesExtension.actions!;
    const enabled = (a: typeof copy) => a!.enabled!(editorStore.getState(), modelStore.getState());
    expect([copy!.modShortcut, paste!.modShortcut]).toEqual(['c', 'v']);
    expect(enabled(copy)).toBe(false);
    selectAll();
    expect(enabled(copy)).toBe(true);
    expect(enabled(paste)).toBe(false);
    copySelection(floorId);
    expect(enabled(paste)).toBe(true);
  });
});
