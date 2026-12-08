import { findDevice, type Id, type Model } from '@el-karta/core';
import { openChild } from '@/features/containers/open-child-store';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';

/**
 * Shows a device picked outside the plan (search, a list, the tree): opens its floor and selects
 * it, which makes it the focus. A container child (a breaker) has no marker, so its container is
 * selected and the child opened in the container's panel.
 */
export function focusDevice(ctx: Pick<CanvasContext, 'openFloor'>, model: Model, deviceId: Id) {
  const found = findDevice(model, deviceId);
  if (!found) return;
  const { placement } = found.device;
  if (placement.kind === 'container') {
    const parent = findDevice(model, placement.parentId);
    if (!parent) return;
    ctx.openFloor(parent.floor.id, [{ collection: 'devices', id: parent.device.id }]);
    openChild(parent.device.id, deviceId);
  } else {
    ctx.openFloor(found.floor.id, [{ collection: 'devices', id: deviceId }]);
  }
}
