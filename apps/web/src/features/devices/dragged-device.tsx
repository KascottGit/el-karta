import type { Device, FloorData } from '@el-karta/core';
import { useMemo } from 'react';
import { Group } from 'react-konva';
import { useModelStore } from '@/model/store';
import { useCanvasColors } from '@/ui/theme/tokens';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { deviceAppearance, tintColor, type DeviceTint } from './appearance';
import { useDraggedDevice } from './device-drag';
import { deviceIssuesOn, deviceTint } from './device-issues';
import type { DevicePreview } from './device-tool';
import { deviceMark } from './device-marks';
import { Footprint, Markers } from './device-shapes';
import { markerStyle } from './marker-style';

/**
 * A device that is not (or not yet) where the model has it, such as a drag preview or where a tool
 * would place one: its marker or footprint in `tint`, outlined as selected when `selected`.
 */
export function DeviceGhost({
  data,
  device,
  tint = deviceAppearance(device).tone,
  selected,
}: {
  data: FloorData;
  device: Device;
  tint?: DeviceTint | undefined;
  selected: boolean;
}) {
  const c = useCanvasColors();
  const color = tintColor(c, tint);
  const mark = useMemo(() => deviceMark(data, device), [data, device]);
  const groups = useMemo(
    () =>
      mark && !mark.footprint
        ? [
            {
              style: markerStyle(
                c,
                deviceAppearance(device).shape,
                color,
                selected ? 'selected' : 'plain',
              ),
              at: [mark.at],
            },
          ]
        : [],
    [mark, device, color, selected, c],
  );
  if (!mark) return null;
  return mark.footprint ? (
    <Footprint
      corners={mark.footprint}
      color={selected ? c.selection.stroke : tintColor(c, deviceAppearance(device).tone)}
      selected={selected}
    />
  ) : (
    <Markers groups={groups} />
  );
}

/** Opacity of where a tool would place a device. */
const PREVIEW_OPACITY = 0.6;

/** Where a device tool would place a device on this floor (`DevicePreview`), faded. */
export function DevicePreviewGhost({
  ctx,
  preview,
}: {
  ctx: CanvasContext;
  preview: DevicePreview | null;
}) {
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  if (!data || preview?.floorId !== ctx.floorId) return null;
  return (
    <Group opacity={PREVIEW_OPACITY} listening={false}>
      <DeviceGhost data={data} device={preview.device} selected={false} />
    </Group>
  );
}

/**
 * The device being dragged, where it would be after the drop, drawn on the overlays so the drag
 * redraws only them (see `device-drag.ts`).
 */
export function DraggedDevice({ ctx }: { ctx: CanvasContext }) {
  const floor = useModelStore((s) => s.model?.floors[ctx.floorId]);
  const model = useModelStore((s) => s.model);
  const device = useDraggedDevice(ctx.floorId);
  const tint = useMemo(
    () => (model && device ? deviceTint(deviceIssuesOn(model, ctx.floorId), device) : undefined),
    [model, ctx.floorId, device],
  );
  if (!floor || !device) return null;
  return <DeviceGhost data={floor.data} device={device} tint={tint} selected />;
}
