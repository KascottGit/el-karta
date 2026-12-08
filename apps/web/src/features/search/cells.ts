import { gridCell, type FloorData, type Grid, type GridLine } from '@el-karta/core';
import type { Rect } from '@/features/floorplan/canvas/rect';
import { contentBounds, gridExtent } from '@/features/floorplan/grid/extent';
import { itemAnchor } from '@/features/floorplan/grid/item-anchor';

export interface Cell {
  /** The `gridCell` name, such as "C4"; for a grid of one axis just "C". */
  name: string;
  /** Labels of the crossing's lines; empty for an axis without lines. */
  x: string;
  y: string;
}

/** Every named grid location of a grid: each x line crossed with each y line. */
export function gridCells(grid: Grid): Cell[] {
  if (grid.xLines.length === 0 && grid.yLines.length === 0) return [];
  const xs: (GridLine | null)[] = grid.xLines.length > 0 ? grid.xLines : [null];
  const ys: (GridLine | null)[] = grid.yLines.length > 0 ? grid.yLines : [null];
  return xs.flatMap((x) =>
    ys.map((y) => ({
      name: `${x?.label ?? ''}${y?.label ?? ''}`,
      x: x?.label ?? '',
      y: y?.label ?? '',
    })),
  );
}

const DEFAULT_HALF = 2.5;

function band(lines: readonly GridLine[], label: string, fallback: readonly [number, number]) {
  const line = lines.find((l) => l.label === label);
  if (!line) return fallback;
  const gaps = lines.filter((l) => l !== line).map((l) => Math.abs(l.pos - line.pos));
  const half = gaps.length > 0 ? Math.min(...gaps) / 2 : DEFAULT_HALF;
  return [line.pos - half, line.pos + half] as const;
}

/** The area a grid location stands for: half a grid step around the crossing; a missing axis spans the floor. */
export function cellBounds(data: FloorData, x: string, y: string): Rect | null {
  const { grid } = data;
  if (!grid) return null;
  const extent = gridExtent(grid, contentBounds(data));
  if (!extent) return null;
  const [minX, maxX] = band(grid.xLines, x, [extent.minX, extent.maxX]);
  const [minY, maxY] = band(grid.yLines, y, [extent.minY, extent.maxY]);
  return { minX, maxX, minY, maxY };
}

/** The floor's plan devices (not breakers inside a panel) whose grid location is `name`. */
export function devicesInCell(data: FloorData, grid: Grid, name: string): string[] {
  const wanted = name.toLowerCase();
  return Object.values(data.devices)
    .filter((d) => d.placement.kind !== 'container')
    .filter((d) => {
      const at = itemAnchor(data, { collection: 'devices', id: d.id });
      return at !== null && gridCell(grid, at)?.toLowerCase() === wanted;
    })
    .map((d) => d.id);
}
