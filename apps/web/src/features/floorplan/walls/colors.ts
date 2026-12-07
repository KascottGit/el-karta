import type { CanvasColors } from '@/ui/theme/tokens';

export const wallColors = (c: CanvasColors) => ({
  wall: c.wall.fill,
  draft: c.selection.translucent,
  draftLine: c.selection.stroke,
  handle: c.handle.resize,
});
