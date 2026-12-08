import type { IssueSeverity } from '@el-karta/core';

const RANK: Record<IssueSeverity, number> = { info: 0, warning: 1, error: 2 };

export const moreSevere = (a: IssueSeverity, b: IssueSeverity): IssueSeverity =>
  RANK[b] > RANK[a] ? b : a;

/** The most severe level among an item's issues, for colouring it, or null without issues. */
export function worstSeverity(
  issues: readonly { severity: IssueSeverity }[] | undefined,
): IssueSeverity | null {
  if (!issues?.length) return null;
  return issues.reduce<IssueSeverity>((worst, i) => moreSevere(worst, i.severity), 'info');
}
