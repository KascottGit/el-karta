import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DARK_BRIGHTNESS,
  MIN_DARK_BRIGHTNESS,
  planDimmingStore,
  planDimOpacity,
  planDrawing,
} from './dimming-store';

describe('plan dimming', () => {
  it('dims the plan only in dark mode, by default to 60 % brightness', () => {
    expect(planDimOpacity('light', DEFAULT_DARK_BRIGHTNESS)).toBe(0);
    expect(planDimOpacity('dark', DEFAULT_DARK_BRIGHTNESS)).toBeCloseTo(0.4);
    expect(planDimOpacity('dark', 1)).toBe(0);
  });

  it.each([
    [1, 0.6],
    [0.5, 0.6],
    [0.3, 0.2],
    [0.8, 1],
  ])('shows the plan at %s opacity and %s brightness', (opacity, brightness) => {
    // One channel of the plan, the canvas background under the layer, and canvas compositing with
    // premultiplied alpha: `source-over` for the image, the drawing's mode for the rectangle.
    const plan = 0.9;
    const canvas = 0.07;
    const dim = 0;
    const drawing = planDrawing(opacity, planDimOpacity('dark', brightness));
    let layer = { c: plan * drawing.imageOpacity, a: drawing.imageOpacity };
    const src = { c: dim * drawing.dimOpacity, a: drawing.dimOpacity };
    expect(drawing.dimComposite).toBe('source-atop');
    layer = { c: src.c * layer.a + layer.c * (1 - src.a), a: layer.a };
    const shown = layer.c + canvas * (1 - layer.a);
    expect(shown).toBeCloseTo(opacity * brightness * plan + (1 - opacity) * canvas, 10);
  });

  it('never dims the plan out of sight', () => {
    expect(planDimOpacity('dark', 0)).toBeCloseTo(1 - MIN_DARK_BRIGHTNESS);
    planDimmingStore.getState().setDarkBrightness(0);
    expect(planDimmingStore.getState().darkBrightness).toBe(MIN_DARK_BRIGHTNESS);
    planDimmingStore.getState().setDarkBrightness(0.8);
    expect(planDimmingStore.getState().darkBrightness).toBe(0.8);
  });
});
