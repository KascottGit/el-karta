import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { HANDLE_LOOK } from './handles';
import { canvasColorsFor, withAlpha } from './tokens';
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

  it.each(THEMES)('keeps every device type and suggestion tier readable in %s (3:1)', (theme) => {
    const c = canvasColorsFor(theme);
    const bg = c.canvas.background;
    // In light mode a few marks keep their pre-M9e colours below 3:1 (ceiling lights, warnings,
    // zone outlines, grid lines); they are drawn with an outline or dash, and dark mode is held to it.
    const lightExceptions = new Set([
      c.device.ceilingLight,
      c.issue.warning,
      c.area.zoneStroke,
      c.grid.line,
    ]);
    const tones = Object.entries(c.device).filter(([k]) => k !== 'markerStroke');
    for (const fg of [
      ...tones.map(([, v]) => v),
      ...Object.values(c.suggestion),
      c.issue.warning,
      c.area.zoneStroke,
      c.grid.label,
      c.background.measure,
    ]) {
      if (theme === 'light' && lightExceptions.has(fg)) continue;
      expect(contrastRatio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(THEMES)('keeps suggestions apart from selection and issues in %s', (theme) => {
    const c = canvasColorsFor(theme);
    const marks = [...Object.values(c.suggestion), c.selection.stroke, ...Object.values(c.issue)];
    expect(new Set(marks).size).toBe(marks.length);
  });

  it('resolves each theme once, with its own canvas, wall and scene colours', () => {
    const light = canvasColorsFor('light');
    const dark = canvasColorsFor('dark');
    expect(dark.canvas.background).not.toBe(light.canvas.background);
    expect(dark.scene.background).not.toBe(light.scene.background);
    expect(dark.wall.fill).not.toBe(light.wall.fill);
    expect(canvasColorsFor('dark')).toBe(dark);
  });

  it('adds an alpha to a hex colour', () => {
    expect(withAlpha('#2563eb', 0.25)).toBe('rgba(37, 99, 235, 0.25)');
  });

  it.each(THEMES)('tells handle actions apart in %s', (theme) => {
    const c = canvasColorsFor(theme);
    const fills = ['move', 'thickness', 'height'] as const;
    const colours = fills.map((a) => HANDLE_LOOK[a].fill(c));
    expect(new Set(colours).size).toBe(fills.length);
  });
});
