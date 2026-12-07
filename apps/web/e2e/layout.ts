import { expect, type Locator, type Page } from '@playwright/test';

type Box = { x: number; y: number; width: number; height: number };

/** The 2D canvas and the 3D view, whichever the editor shows. */
const viewports = (page: Page): Locator[] => [
  page.getByTestId('floor-editor-canvas'),
  page.getByTestId('view3d-canvas'),
];

async function boxes(page: Page): Promise<(Box | null)[]> {
  return Promise.all(
    viewports(page).map(async (l) => ((await l.count()) > 0 ? l.first().boundingBox() : null)),
  );
}

/**
 * Asserts that `action` leaves the size and position of the 2D canvas and the 3D view unchanged:
 * nothing around the canvas (status, hints, panels, the sheet) may move it while someone edits
 * (ADR 0012). `action` may run several steps; the boxes are compared before and after each
 * `check()` it calls, and at the end.
 */
export async function expectStableViewport(
  page: Page,
  action: (check: (label: string) => Promise<void>) => Promise<void>,
) {
  const before = await boxes(page);
  expect(before.some(Boolean), 'no canvas or 3D view on the page').toBe(true);
  const check = async (label: string) => {
    expect(await boxes(page), `viewport moved: ${label}`).toEqual(before);
  };
  await action(check);
  await check('after the action');
}

/** The controls drawn over the canvas: the floating buttons and the side panel or sheet. */
const overlays = (page: Page) =>
  page.locator('[data-slot="floating-buttons"] > *, [aria-label="Egenskaper"]');

/**
 * Whether a page point is clear of the controls over the canvas, at least `margin` px from each,
 * as they are laid out now: a tap or drag there reaches the canvas or the 3D view.
 */
export async function clearOfOverlays(page: Page, margin = 8) {
  const found = await overlays(page).all();
  const rects = (await Promise.all(found.map((l) => l.boundingBox()))).filter(
    (b): b is Box => b !== null,
  );
  return (p: { x: number; y: number }) =>
    rects.every(
      (r) =>
        p.x < r.x - margin ||
        p.x > r.x + r.width + margin ||
        p.y < r.y - margin ||
        p.y > r.y + r.height + margin,
    );
}
