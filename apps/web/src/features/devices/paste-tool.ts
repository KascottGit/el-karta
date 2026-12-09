import { ClipboardPaste } from 'lucide-react';
import type { Tool } from '@/features/floorplan/canvas/extension';
import { endPaste, pasteAt, pasteReach } from './clipboard-actions';
import { setGhostAt } from './clipboard-store';

/**
 * Places the clipboard where it is tapped, once (decision 7 of M7). A ghost of the copies follows
 * a mouse and sits at the view centre otherwise; Escape cancels. Started by "Klistra in", so it
 * has no toolbar button.
 */
export const pasteTool: Tool = {
  id: 'paste',
  label: 'bulk.clipboard.paste',
  icon: ClipboardPaste,
  group: 'devices',
  order: 90,
  hidden: true,
  cursor: 'copy',
  onHover: (p) => {
    setGhostAt(p.world);
  },
  onLeave: () => {
    setGhostAt(null);
  },
  onTap: (p, ctx) => {
    pasteAt(ctx.floorId, p.world, pasteReach(p.kind, ctx));
    endPaste();
  },
  onKeyDown: (e) => {
    if (e.key !== 'Escape') return false;
    endPaste();
    return true;
  },
  onDeactivate: () => {
    setGhostAt(null);
  },
};
