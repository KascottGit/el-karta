import type { Page } from '@playwright/test';
import { EDITOR_STORE, type Pt } from './app-modules';

/** Centres the 2D view on `at` at `scale` px/m, putting it at `(fx, fy)` of the canvas. */
export async function zoomTo(page: Page, at: Pt, scale: number, fx: number, fy: number) {
  const box = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
  await page.evaluate(
    async ([url, viewport]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: { getState(): { setViewport(v: typeof viewport): void } };
      };
      editorStore.getState().setViewport(viewport);
    },
    [
      EDITOR_STORE,
      { x: box.width * fx - at.x * scale, y: box.height * fy - at.y * scale, scale },
    ] as const,
  );
}
