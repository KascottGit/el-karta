import type { Snap, SnapKind } from '@el-karta/core';
import type { MessageKey } from '../canvas/extension';

/** What a drag snapped to, as the short label next to the dragged handle names it. */
export type SnapLabelKind = 'wall' | 'corner' | 'midpoint' | 'grid' | 'angle';

const FROM_SNAP: Readonly<Record<SnapKind, SnapLabelKind>> = {
  endpoint: 'corner',
  midpoint: 'midpoint',
  wall: 'wall',
  grid: 'grid',
  angle: 'angle',
};

/** The label kind of a point snap, or null for a free point. */
export const snapLabelKind = (snap: Snap | null | undefined): SnapLabelKind | null =>
  !snap || snap.kind === 'none' ? null : FROM_SNAP[snap.kind];

export const snapLabelKey = (kind: SnapLabelKind): MessageKey => `snapping.target.${kind}`;
