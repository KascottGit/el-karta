import type { Model } from '@el-karta/core';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { editorStore } from '@/features/floorplan/editor-store';
import { focusDevice } from '@/features/linked/focus-device';
import { cellBounds } from './cells';
import type { SearchTarget } from './search-provider';

/** Shows what a result stands for: a device is focused, a room or zone selected, a grid location fitted. */
export function pickResult(
  ctx: Pick<CanvasContext, 'openFloor'>,
  model: Model,
  target: SearchTarget,
) {
  switch (target.kind) {
    case 'device':
      focusDevice(ctx, model, target.deviceId);
      return;
    case 'item':
      ctx.openFloor(target.floorId, [target.item]);
      return;
    case 'cell': {
      const floor = model.floors[target.floorId];
      if (!floor) return;
      ctx.openFloor(target.floorId);
      const bounds = cellBounds(floor.data, target.x, target.y);
      if (bounds) editorStore.getState().fit(bounds);
      return;
    }
  }
}
