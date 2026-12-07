import { expect, type Page } from '@playwright/test';
import type { View3dItem } from '../src/features/view3d/dev-hook-types';
import type { HandleName } from '../src/features/view3d/gizmos/handle-names';
import { clearOfOverlays } from './layout';

export type { HandleName, View3dItem };

export const view3dCanvas = (page: Page) => page.getByTestId('view3d-canvas').locator('canvas');

async function toPage(page: Page, at: { x: number; y: number } | null) {
  const box = await view3dCanvas(page).boundingBox();
  return box && at ? { x: box.x + at.x, y: box.y + at.y } : null;
}

/**
 * Reads `read` until it gives the same non-null value twice in a row, so the view has settled
 * after a resize (a side panel opening or closing) or a camera move.
 */
async function settled<T>(read: () => Promise<T | null>): Promise<T> {
  let last = '';
  const latest: { value: T | null } = { value: null };
  await expect
    .poll(
      async () => {
        latest.value = await read();
        const now = JSON.stringify(latest.value);
        const same = latest.value !== null && now === last;
        last = now;
        return same;
      },
      { intervals: [100] },
    )
    .toBe(true);
  if (latest.value === null) throw new Error('3D view did not settle');
  return latest.value;
}

/**
 * The 3D canvas's box in page pixels once it fills its container. Right after the view mounts the
 * canvas can still have the default 300×150 size until three.js has measured the container.
 */
export async function view3dBox(page: Page) {
  await expect(view3dCanvas(page)).toBeVisible();
  return settled(async () => {
    const [canvas, container] = await Promise.all([
      view3dCanvas(page).boundingBox(),
      page.getByTestId('view3d-canvas').boundingBox(),
    ]);
    const fills =
      canvas &&
      container &&
      Math.abs(canvas.width - container.width) < 1 &&
      Math.abs(canvas.height - container.height) < 1;
    return fills ? canvas : null;
  });
}

/** Where an item is drawn in the 3D view, in page pixels; waits until the view has drawn it. */
export async function itemOnPage(page: Page, item: View3dItem): Promise<{ x: number; y: number }> {
  await expect(view3dCanvas(page)).toBeVisible();
  return settled(async () =>
    toPage(page, await page.evaluate((i) => window.__view3d?.screenPosition(i) ?? null, item)),
  );
}

/**
 * The first of `items` that a tap in the 3D view can reach, and where, in page pixels: drawn in
 * the view, clear of the floating buttons and the panel, and inside `clear` when given.
 */
export async function firstOnPage(
  page: Page,
  items: readonly View3dItem[],
  clear: (p: { x: number; y: number }) => boolean = () => true,
) {
  await expect(view3dCanvas(page)).toBeVisible();
  return settled(async () => {
    const box = await view3dCanvas(page).boundingBox();
    if (!box) return null;
    const drawn = await page.evaluate(
      (list) =>
        list.flatMap((item) => {
          const at = window.__view3d?.screenPosition(item);
          return at ? [{ item, at }] : [];
        }),
      items,
    );
    const free = await clearOfOverlays(page);
    for (const { item, at } of drawn) {
      const onPage = { x: box.x + at.x, y: box.y + at.y };
      if (free(onPage) && clear(onPage)) return { item, at: onPage };
    }
    return null;
  });
}

/** How many times each floor's merged geometry has been built. */
export const view3dBuilds = (page: Page) => page.evaluate(() => window.__view3d?.builds() ?? {});

/**
 * Where a handle of the gizmo shown for the selected wall or opening is, in page pixels, and the
 * unit direction on screen that drags it the positive way; waits until the view has settled.
 */
export async function gizmoHandleOnPage(page: Page, name: HandleName) {
  await expect(view3dCanvas(page)).toBeVisible();
  const found = await settled(async () => {
    const handle = await page.evaluate((n) => window.__view3d?.gizmoHandle(n) ?? null, name);
    const at = handle && (await toPage(page, handle));
    return handle && at ? { ...at, axis: handle.axis } : null;
  });
  expect((await clearOfOverlays(page))(found), `${name} handle is under a control`).toBe(true);
  return found;
}

/** The selected items the 3D view highlights. */
export const view3dHighlighted = (page: Page) =>
  page.evaluate(() => window.__view3d?.highlighted() ?? []);
