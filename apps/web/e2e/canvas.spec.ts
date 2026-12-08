import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  countRenderWindowChanges,
  EDITOR_STORE,
  MODEL_STORE,
  readEditor,
  readTestHandle,
  worldToPage,
  type Pt,
} from './app-modules';
import { actionItem } from './editor';

/** Konva draws on the next animation frame, so wait until two screenshots agree. */
async function settledScreenshot(locator: Locator) {
  let previous = await locator.screenshot();
  for (;;) {
    const next = await locator.screenshot();
    if (Buffer.compare(previous, next) === 0) return next;
    previous = next;
  }
}

async function openSmall(page: Page, query = '') {
  await page.goto(`/dev/synthetic/small${query}`);
  const canvas = page.getByTestId('floor-editor-canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  return { canvas, box: (await canvas.boundingBox())! };
}

/** Opens the editor with the dev test handle and returns its position on the page. */
async function openWithTestHandle(page: Page) {
  await openSmall(page, '?test-handle');
  const { viewport } = await readEditor(page);
  const { at } = await readTestHandle(page);
  const toPage = await worldToPage(page);
  return { viewport, start: at, handle: toPage(at), toWorld: (dx: number) => dx / viewport.scale };
}

/** The selected item ids, and a point on the topmost wall of the open floor, clear of its openings. */
const readTopWall = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<
                string,
                {
                  data: {
                    walls: Record<string, { id: string; a: Pt; b: Pt }>;
                    openings: Record<string, { wallId: string; offset: number; width: number }>;
                    devices: Record<
                      string,
                      { placement: { kind: string; wallId?: string; offset?: number } }
                    >;
                  };
                }
              >;
            };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string; selection: { id: string }[] } };
      };
      const { floorId, selection } = editorStore.getState();
      const { walls, openings, devices } = modelStore.getState().model.floors[floorId]!.data;
      const top = Object.values(walls)
        .filter((w) => w.a.y === w.b.y)
        .reduce((best, w) => (w.a.y < best.a.y ? w : best));
      const length = Math.abs(top.b.x - top.a.x);
      // Tap in the widest stretch of the wall without openings or device markers on it.
      const taken = [
        ...Object.values(openings)
          .filter((o) => o.wallId === top.id)
          .map((o) => [o.offset, o.offset + o.width] as const),
        ...Object.values(devices)
          .filter((d) => d.placement.kind === 'wall' && d.placement.wallId === top.id)
          .map((d) => [d.placement.offset ?? 0, d.placement.offset ?? 0] as const),
      ].sort((p, q) => p[0] - q[0]);
      let from = 0;
      let best = { gap: -1, at: 0 };
      for (const [start, end] of [...taken, [length, length] as const]) {
        if (start - from > best.gap) best = { gap: start - from, at: (from + start) / 2 };
        from = Math.max(from, end);
      }
      const t = best.at / length;
      return {
        selected: selection.map((s) => s.id),
        id: top.id,
        middle: { x: top.a.x + t * (top.b.x - top.a.x), y: top.a.y },
      };
    },
    [MODEL_STORE, EDITOR_STORE] as const,
  );

/**
 * Pans down within the render window, so only the stage moves and nothing re-renders, then
 * checks that taps hit the wall where it is now drawn, not where it was: the hit graph is redrawn
 * lazily after a pan (ADR 0006).
 */
async function checkHitsAfterPan(
  page: Page,
  box: { x: number; y: number },
  pan: (from: Pt, to: Pt) => Promise<void>,
  tap: (at: Pt) => Promise<void>,
) {
  const { viewport } = await readEditor(page);
  const wall = await readTopWall(page);
  const toPage = (p: Pt, dy = 0) => ({
    x: box.x + p.x * viewport.scale + viewport.x,
    y: box.y + p.y * viewport.scale + viewport.y + dy,
  });
  const windowChanges = await countRenderWindowChanges(page);
  const from = { x: box.x + 5, y: box.y + 5 };
  await pan(from, { x: from.x, y: from.y + 60 });
  expect((await readEditor(page)).viewport.y).toBeCloseTo(viewport.y + 60, 5);
  expect(await windowChanges()).toBe(0);

  await tap(toPage(wall.middle));
  expect((await readTopWall(page)).selected).toEqual([]);
  await tap(toPage(wall.middle, 60));
  expect((await readTopWall(page)).selected).toEqual([wall.id]);
}

test('after a pan, a click selects a wall where it is drawn now', async ({ page }) => {
  const { box } = await openSmall(page);
  await checkHitsAfterPan(
    page,
    box,
    async (from, to) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await page.mouse.up({ button: 'middle' });
    },
    (at) => page.mouse.click(at.x, at.y),
  );
});

test('a mouse drag on a handle moves the handle, not the view or the selection; Escape cancels', async ({
  page,
}) => {
  const { viewport, start, handle, toWorld } = await openWithTestHandle(page);

  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x + 40, handle.y + 20, { steps: 8 });
  await page.mouse.up();
  const moved = await readTestHandle(page);
  expect(moved.events[0]).toBe('start:mouse');
  expect(moved.events.at(-1)).toBe('end');
  expect(moved.at.x).toBeCloseTo(start.x + toWorld(40), 5);
  expect(moved.at.y).toBeCloseTo(start.y + toWorld(20), 5);
  expect(await readEditor(page)).toMatchObject({ viewport, selection: 0 });

  const from = { x: handle.x + 40, y: handle.y + 20 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.move(from.x + 90, from.y, { steps: 3 });
  await page.mouse.up();
  const cancelled = await readTestHandle(page);
  expect(cancelled.events.at(-1)).toBe('cancel');
  expect(cancelled.at).toEqual(moved.at);
  expect(await readEditor(page)).toMatchObject({ viewport, selection: 0, tool: 'select' });
});

test('selecting a wall, deselecting it with Escape, deleting it with the keyboard, undo and redo', async ({
  page,
}) => {
  const { canvas, box } = await openSmall(page);
  const undo = page.getByRole('button', { name: 'Ångra' });
  const redo = page.getByRole('button', { name: 'Gör om' });
  const selected = async () => (await readEditor(page)).selection;
  await expect(await actionItem(page, 'Ta bort markerade')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(undo).toBeDisabled();

  // The small villa is fitted to the canvas, so its outer wall runs just inside the left padding.
  const before = await settledScreenshot(canvas);
  let x = box.x + 10;
  for (; x < box.x + box.width / 2 && (await selected()) === 0; x += 2) {
    await page.mouse.click(x, box.y + box.height / 2);
  }
  expect(await selected()).toBe(1);
  await page.keyboard.press('Escape');
  await expect.poll(selected).toBe(0);
  await page.mouse.click(x - 2, box.y + box.height / 2);
  await expect.poll(selected).toBe(1);

  await page.keyboard.press('Delete');
  await expect.poll(selected).toBe(0);
  await expect(undo).toBeEnabled();
  const deleted = await settledScreenshot(canvas);
  expect(Buffer.compare(before, deleted)).not.toBe(0);

  await page.keyboard.press('Control+z');
  await expect(redo).toBeEnabled();
  await expect(undo).toBeDisabled();
  await page.keyboard.press('Control+Shift+z');
  await expect(undo).toBeEnabled();
  await expect(redo).toBeDisabled();
});

test('a tool panel floats over the canvas on a desktop, leaving its size and view unchanged', async ({
  page,
}) => {
  const { canvas, box } = await openSmall(page);
  const { viewport } = await readEditor(page);
  await page.keyboard.press('w');
  const panel = page.getByRole('complementary');
  await expect(panel).toBeVisible();
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.x).toBeLessThan(box.x + box.width);
  expect(await canvas.boundingBox()).toEqual(box);
  expect((await readEditor(page)).viewport).toEqual(viewport);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('after a pan, a tap selects a wall where it is drawn now', async ({ page }) => {
    const { box } = await openSmall(page);
    const cdp = await page.context().newCDPSession(page);
    await checkHitsAfterPan(
      page,
      box,
      async (from, to) => {
        const finger = (y: number) => [{ x: from.x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: finger(from.y),
        });
        for (let i = 1; i <= 6; i++) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: finger(from.y + ((to.y - from.y) * i) / 6),
          });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      (at) => page.touchscreen.tap(at.x, at.y),
    );
  });

  test('two fingers pinch-zoom the plan', async ({ page }) => {
    const { box } = await openSmall(page);
    const cdp = await page.context().newCDPSession(page);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const fingers = (spread: number) => [
      { x: cx - spread, y: cy, id: 1 },
      { x: cx + spread, y: cy, id: 2 },
    ];

    const before = await readEditor(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(30) });
    for (let spread = 35; spread <= 120; spread += 5) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: fingers(spread),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const pinched = await readEditor(page);
    expect(pinched.viewport.scale / before.viewport.scale).toBeCloseTo(4, 1);
    expect(pinched.selection).toBe(0);

    await page.getByRole('button', { name: 'Visa hela planen' }).tap();
    const fitted = await readEditor(page);
    for (const key of ['x', 'y', 'scale'] as const) {
      expect(fitted.viewport[key]).toBeCloseTo(before.viewport[key], 6);
    }
  });

  test('a finger drag that starts just beside a handle moves the handle', async ({ page }) => {
    const { viewport, start, handle, toWorld } = await openWithTestHandle(page);
    const cdp = await page.context().newCDPSession(page);
    // 14 px from the centre of an 8 px dot: outside it, but within a fingertip's reach.
    const finger = { x: handle.x + 14, y: handle.y, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
    for (let dy = 5; dy <= 60; dy += 5) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ ...finger, y: finger.y + dy }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    const moved = await readTestHandle(page);
    expect(moved.events[0]).toBe('start:touch');
    expect(moved.events.at(-1)).toBe('end');
    expect(moved.at.y).toBeCloseTo(start.y + toWorld(60), 5);
    expect(await readEditor(page)).toMatchObject({ viewport, selection: 0 });
  });
});
