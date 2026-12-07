import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DARK_BRIGHTNESS,
  MIN_DARK_BRIGHTNESS,
  planDimmingStore,
  planDimOpacity,
} from './dimming-store';

describe('plan dimming', () => {
  it('dims the plan only in dark mode, by default to 60 % brightness', () => {
    expect(planDimOpacity('light', DEFAULT_DARK_BRIGHTNESS)).toBe(0);
    expect(planDimOpacity('dark', DEFAULT_DARK_BRIGHTNESS)).toBeCloseTo(0.4);
    expect(planDimOpacity('dark', 1)).toBe(0);
  });

  it('never dims the plan out of sight', () => {
    expect(planDimOpacity('dark', 0)).toBeCloseTo(1 - MIN_DARK_BRIGHTNESS);
    planDimmingStore.getState().setDarkBrightness(0);
    expect(planDimmingStore.getState().darkBrightness).toBe(MIN_DARK_BRIGHTNESS);
    planDimmingStore.getState().setDarkBrightness(0.8);
    expect(planDimmingStore.getState().darkBrightness).toBe(0.8);
  });
});
