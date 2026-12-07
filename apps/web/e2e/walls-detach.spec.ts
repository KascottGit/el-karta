import { expect, test, type Page } from '@playwright/test';
import { readOpenFloor, readSelection, worldToPage, type Pt } from './app-modules';
import { openSynthetic } from './editor';
import { finger, mouse, type Input } from './input';
import { setWallHandleMode, zoomTo, type WallHandleMode } from './walls-view';

interface Wall {
  id: string;
  a: Pt;
  b: Pt;
}
interface Opening {
  wallId: string;
  offset: number;
  width: number;
}

const PULL = 0.6;
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

const readFloor = (page: Page) =>
  readOpenFloor<{ walls: Record<string, Wall>; openings: Record<string, Opening> }>(page, [
    'walls',
    'openings',
  ]);

/** Ends of other walls within a centimetre of `p`. */
const othersAt = (walls: readonly Wall[], p: Pt, except: string) =>
  walls.flatMap((w) =>
    w.id === except
      ? []
      : (['a', 'b'] as const)
          .filter((e) => dist(w[e], p) <= 0.01)
          .map((end) => ({ id: w.id, end })),
  );

type Area = (p: Pt) => boolean;

/** Pixels per metre the view is zoomed to around the corner. */
const SCALE = 100;
/** Where along the wall, from the corner, it is tapped to select it. */
const TAP_AT = 1;

/**
 * A wall at least 2 m long with an end in a corner of three or more walls, and the view centred on
 * that corner at `(fx, fy)` of the canvas so that a spot on the wall clear of openings and a point
 * `PULL` metres from the corner, square to the wall, are inside `area` (page pixels).
 */
async function findCorner(page: Page, area: Area, fx: number, fy: number) {
  const { walls, openings } = await readFloor(page);
  const all = Object.values(walls);
  for (const w of all) {
    const length = dist(w.a, w.b);
    if (length < 2) continue;
    for (const end of ['a', 'b'] as const) {
      const at = w[end];
      const others = othersAt(all, at, w.id);
      const far = end === 'a' ? w.b : w.a;
      const u = { x: (far.x - at.x) / length, y: (far.y - at.y) / length };
      const tap = { x: at.x + u.x * TAP_AT, y: at.y + u.y * TAP_AT };
      const offset = end === 'a' ? TAP_AT : length - TAP_AT;
      const clearOfOpenings = Object.values(openings).every(
        (o) => o.wallId !== w.id || offset < o.offset - 0.3 || offset > o.offset + o.width + 0.3,
      );
      if (others.length < 2 || !clearOfOpenings) continue;
      await zoomTo(page, at, SCALE, fx, fy);
      const toPage = await worldToPage(page);
      if (!area(toPage(at)) || !area(toPage(tap))) continue;
      for (const side of [1, -1]) {
        const to = { x: at.x - u.y * side * PULL, y: at.y + u.x * side * PULL };
        if (area(toPage(to))) return { wall: w, end, at, tap, to, others };
      }
    }
  }
  throw new Error('No wall at a three-wall corner that fits in view');
}

/**
 * Selects a wall at a three-wall corner, drags its end away with `detached` (the panel toggle or a
 * held modifier), checks that only that end moved and the others are still joined, and undoes it
 * in one step.
 */
async function detachEnd(
  page: Page,
  input: Input,
  area: Area,
  centre: { fx: number; fy: number },
  detached: (go: () => Promise<void>) => Promise<void>,
  mode?: WallHandleMode,
) {
  const { wall, end, at, tap, to, others } = await findCorner(page, area, centre.fx, centre.fy);
  const before = (await readFloor(page)).walls;
  const toPage = await worldToPage(page);
  await input.tap(toPage(tap));
  expect(await readSelection(page)).toEqual([{ collection: 'walls', id: wall.id }]);
  if (mode) await setWallHandleMode(page, mode);

  await detached(() => input.drag(toPage(at), toPage(to)));
  const after = (await readFloor(page)).walls;
  expect(dist(after[wall.id]![end], at)).toBeGreaterThan(PULL / 2);
  for (const o of others) expect(after[o.id]![o.end]).toEqual(before[o.id]![o.end]);
  await input.button('Ångra');
  expect((await readFloor(page)).walls).toEqual(before);
  return toPage(tap);
}

test('Ctrl held while dragging a wall end detaches it, in the default Flytta mode', async ({
  page,
}) => {
  await openSynthetic(page, 'small');
  const box = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
  // Clear of the toolbar on the left and the side panel at the top right.
  const area: Area = (p) =>
    p.x > box.x + 80 &&
    p.x < box.x + box.width - 360 &&
    p.y > box.y + 40 &&
    p.y < box.y + box.height - 80;
  await detachEnd(page, mouse(page), area, { fx: 0.4, fy: 0.5 }, async (go) => {
    await page.keyboard.down('Control');
    await go();
    await page.keyboard.up('Control');
  });
  await expect(page.getByLabel('Lossa hörn')).not.toBeChecked();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('"Lossa hörn" detaches the selected wall’s end with a finger', async ({ page }) => {
    await openSynthetic(page, 'small');
    const box = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
    // Above the bottom sheet that opens for the selected wall.
    const area: Area = (p) =>
      p.x > box.x + 40 &&
      p.x < box.x + box.width - 40 &&
      p.y > box.y + 60 &&
      p.y < box.y + box.height * 0.45;
    const input = await finger(page);
    const toggle = page.getByLabel('Lossa hörn');
    const wallAt = await detachEnd(
      page,
      input,
      area,
      { fx: 0.5, fy: 0.25 },
      async (go) => {
        await toggle.tap();
        await expect(toggle).toBeChecked();
        await go();
      },
      'corners',
    );
    // Deselecting switches it off.
    await page.keyboard.press('Escape');
    await expect.poll(() => readSelection(page)).toEqual([]);
    await input.tap(wallAt);
    await expect(toggle).not.toBeChecked();
  });
});
