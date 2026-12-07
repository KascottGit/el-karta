/**
 * How suggested items (AI or rules) are drawn, so they never look like confirmed data: translucent,
 * dashed, and coloured by confidence (`suggestion.high | medium | low` in `ui/theme/tokens.ts`).
 */
export const suggestionStyle = {
  opacity: 0.55,
  dash: [6, 4],
  /** Confidence at or above `high` counts as high; below `medium` as low. */
  thresholds: { high: 0.8, medium: 0.5 },
} as const;

export const canvasFont = '"Geist Variable", system-ui, sans-serif';
