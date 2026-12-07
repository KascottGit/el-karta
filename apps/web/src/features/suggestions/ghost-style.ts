import type { IssueSeverity } from '@el-karta/core';
import { suggestionStyle } from '@/features/floorplan/canvas/theme';
import type { CanvasColors } from '@/ui/theme/tokens';

export type ConfidenceTier = keyof CanvasColors['suggestion'];

/** A suggestion without a confidence counts as low, so it never looks surer than it is. */
export function confidenceTier(confidence: number | undefined): ConfidenceTier {
  const { high, medium } = suggestionStyle.thresholds;
  if (confidence === undefined || confidence < medium) return 'low';
  return confidence >= high ? 'high' : 'medium';
}

/** Selection first, then the worst issue, then the confidence. */
export function ghostColor(
  c: CanvasColors,
  confidence: number | undefined,
  severity: IssueSeverity | null,
  selected: boolean,
): string {
  if (selected) return c.selection.stroke;
  if (severity) return c.issue[severity];
  return c.suggestion[confidenceTier(confidence)];
}
