import { useMemo } from 'react';
import { useCanvasColors } from '@/ui/theme/tokens';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { useModelStore } from '@/model/store';
import { deviceMarks } from '@/features/devices/device-marks';
import { DeviceRings } from '@/features/devices/device-rings';
import { CONNECT_TOOL } from '@/features/power/connect-store';
import { useLinked } from './use-linked';

// Keeps these rings off the selection outline around the focused device.
const GAP_PX = 4;

/**
 * Rings the focus's path, circuit and control devices that are on this floor, at their resolved
 * marker positions. Devices without a marker (breakers) are skipped; their panel is on the path.
 * The connect tool's own rings show its members, so these are hidden while it is active.
 */
export function LinkedLayer({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const linked = useLinked();
  const model = useModelStore((s) => s.model);
  const connecting = useEditorStore((s) => s.tool === CONNECT_TOOL);
  const floor = model?.floors[ctx.floorId]?.data;
  const links = linked?.byFloor.get(ctx.floorId);
  const at = useMemo(() => {
    if (!links || !floor) return null;
    const marks = deviceMarks(floor);
    const positions = (ids: readonly string[]) => ids.flatMap((id) => marks[id]?.at ?? []);
    return {
      focus: positions(links.focus),
      path: positions(links.path),
      circuit: positions(links.circuit),
      control: positions(links.control),
    };
  }, [links, floor]);
  if (!at || connecting) return null;
  return (
    <>
      <DeviceRings at={at.circuit} color={c.link.circuit} gapPx={GAP_PX} />
      <DeviceRings at={at.control} color={c.link.control} gapPx={GAP_PX} />
      <DeviceRings at={at.path} color={c.link.path} gapPx={GAP_PX} />
      <DeviceRings at={at.focus} color={c.selection.stroke} gapPx={GAP_PX} />
    </>
  );
}
