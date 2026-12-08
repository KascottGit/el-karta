import type { Device, FloorData, Pt } from '@el-karta/core';
import { useMemo } from 'react';
import { Group } from 'react-konva';
import { useCanvasColors } from '@/ui/theme/tokens';
import { deviceAppearance, tintColor } from './appearance';
import { deviceMark } from './device-marks';
import { Footprint, Markers } from './device-shapes';
import { markerStyle } from './marker-style';

/** Opacity of copies that are not stored yet. */
const GHOST_OPACITY = 0.6;

/**
 * Devices that would be stored (array or paste copies), faded, in their own colours: one painter
 * for every marker and a footprint per sized device. Draw it on `overlays`.
 */
export function CopyGhosts({ data, devices }: { data: FloorData; devices: readonly Device[] }) {
  const c = useCanvasColors();
  const { groups, footprints } = useMemo(() => {
    const byLook = new Map<string, { style: ReturnType<typeof markerStyle>; at: Pt[] }>();
    const footprints: { id: string; corners: readonly Pt[]; color: string }[] = [];
    for (const device of devices) {
      const mark = deviceMark(data, device);
      if (!mark) continue;
      const { shape, tone } = deviceAppearance(device);
      if (mark.footprint) {
        footprints.push({ id: device.id, corners: mark.footprint, color: tintColor(c, tone) });
        continue;
      }
      const key = `${shape}|${tone}`;
      let group = byLook.get(key);
      if (!group) {
        group = { style: markerStyle(c, shape, tintColor(c, tone), 'plain'), at: [] };
        byLook.set(key, group);
      }
      group.at.push(mark.at);
    }
    return { groups: [...byLook.values()], footprints };
  }, [data, devices, c]);
  return (
    <Group opacity={GHOST_OPACITY} listening={false}>
      {footprints.map((f) => (
        <Footprint key={f.id} corners={f.corners} color={f.color} selected={false} />
      ))}
      <Markers groups={groups} />
    </Group>
  );
}
