import type { CanvasColors } from '@/ui/theme/tokens';

// Fills are translucent so the plan image and grid lines below the areas layer stay visible.
export const areaColors = (c: CanvasColors) => ({
  room: c.area.room,
  roomSelected: c.selection.area,
  roomStroke: c.area.roomStroke,
  zone: c.area.zone,
  zoneStroke: c.area.zoneStroke,
  draft: c.selection.stroke,
  draftFill: c.selection.draftFill,
  handle: c.handle.resize,
  midpoint: c.selection.translucent,
  noticeBackground: c.canvas.noticeBackground,
});
