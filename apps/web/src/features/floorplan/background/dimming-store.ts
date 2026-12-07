import { createStore, useStore } from 'zustand';
import { persist } from 'zustand/middleware';
import { useResolvedTheme, type ThemeName } from '@/ui/theme/theme-store';

export const PLAN_DIMMING_STORAGE_KEY = 'el-karta-plan-dimming';
export const DEFAULT_DARK_BRIGHTNESS = 0.6;
export const MIN_DARK_BRIGHTNESS = 0.2;

const clamp = (brightness: number) => Math.min(1, Math.max(MIN_DARK_BRIGHTNESS, brightness));

interface PlanDimmingState {
  /** How bright the plan image is drawn in dark mode, 1 = as it is. A viewing preference per device. */
  darkBrightness: number;
  setDarkBrightness(brightness: number): void;
}

export const planDimmingStore = createStore<PlanDimmingState>()(
  persist(
    (set) => ({
      darkBrightness: DEFAULT_DARK_BRIGHTNESS,
      setDarkBrightness: (brightness) => {
        set({ darkBrightness: clamp(brightness) });
      },
    }),
    { name: PLAN_DIMMING_STORAGE_KEY, partialize: (s) => ({ darkBrightness: s.darkBrightness }) },
  ),
);

/**
 * The opacity of the dark layer drawn over the plan image: the image is dimmed in dark mode, never
 * inverted, so its own colours keep their meaning (ADR 0012). Nothing in light mode.
 */
export const planDimOpacity = (theme: ThemeName, darkBrightness: number): number =>
  theme === 'dark' ? 1 - clamp(darkBrightness) : 0;

export const useDarkBrightness = () => useStore(planDimmingStore, (s) => s.darkBrightness);

export function usePlanDimOpacity(): number {
  return planDimOpacity(useResolvedTheme(), useDarkBrightness());
}

/**
 * How the plan image and its dimming rectangle are drawn so the plan shows at `opacity` and at the
 * chosen brightness. The rectangle is drawn `source-atop`: on the layer's canvas, where the image is
 * drawn first, it darkens only the image's own pixels and keeps their alpha, so the opacity is not
 * applied twice and the canvas background under a see-through plan is not darkened.
 */
export const planDrawing = (opacity: number, dimOpacity: number) => ({
  imageOpacity: opacity,
  dimOpacity,
  dimComposite: 'source-atop' as const,
});
