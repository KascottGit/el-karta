import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { HANDLE_LOOK } from './handles';
import { canvasColorsFor } from './tokens';
import { resolveTheme } from './theme-store';

const THEMES = ['light', 'dark'] as const;

describe('theme', () => {
  it('resolves system from the OS and keeps an explicit choice', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('gives every token a value in both themes', () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'string' ? [k] : keys(v as object).map((s) => `${k}.${s}`),
      );
    expect(keys(canvasColorsFor('dark'))).toEqual(keys(canvasColorsFor('light')));
  });

  it.each(THEMES)('keeps marks readable on the canvas in %s (3:1)', (theme) => {
    const c = canvasColorsFor(theme);
    const bg = c.canvas.background;
    for (const fg of [
      c.selection.stroke,
      c.snap,
      c.issue.error,
      c.wall.fill,
      c.canvas.label,
      c.handle.move,
      c.handle.thickness,
      c.handle.height,
      c.suggestion.high,
    ]) {
      expect(contrastRatio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(THEMES)('tells handle actions apart in %s', (theme) => {
    const c = canvasColorsFor(theme);
    const fills = ['move', 'thickness', 'height'] as const;
    const colours = fills.map((a) => HANDLE_LOOK[a].fill(c));
    expect(new Set(colours).size).toBe(fills.length);
  });
});
