import type { ReactNode } from 'react';
import { useCanvasColors } from '@/ui/theme/tokens';
import type { LinkRole } from './use-linked';

/**
 * Marks a list row's content with the link colour of its role (an accent bar on the start side),
 * so the lists show the same set as the plan. Rows outside the set keep the same (transparent) bar, so nothing shifts when the focus changes.
 */
export function LinkMark({ role, children }: { role: LinkRole | undefined; children: ReactNode }) {
  const c = useCanvasColors();
  const color =
    role === undefined ? 'transparent' : role === 'focus' ? c.selection.stroke : c.link[role];
  return (
    <span
      data-link={role}
      style={{ borderInlineStartColor: color }}
      className="flex min-w-0 flex-1 items-center border-s-4 ps-2"
    >
      {children}
    </span>
  );
}
