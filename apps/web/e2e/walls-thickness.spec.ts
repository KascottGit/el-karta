import { expect, test, type Page } from '@playwright/test';
import {
  EDITOR_STORE,
  MODEL_STORE,
  readOpenFloor,
  readSelection,
  worldToPage,
  type Pt,
} from './app-modules';
import { openSynthetic } from './editor';
import { finger, mouse, type Input } from './input';
import { faceStacks, handleLabels, setWallHandleMode, stackFacing, zoomTo } from './walls-view';

interface Wall {
  id: string;
  a: Pt;
  b: Pt;
  thickness: number;
  provenance: { status: string };
}

const WALLS = '/src/features/floorplan/walls/corner.ts';
/** Pixels per metre: a 30 cm wall is 90 px thick. */
const CLOSE = 300;
/** The face of the added wall, this far outside the dragged face; not a whole centimetre. */
const GAP = 0.255;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const at = (p: Pt, d: Pt, k: number): Pt => ({ x: p.x + d.x * k, y: p.y + d.y * k });

const readWalls = async (page: Page) =>
  (await readOpenFloor<{ walls: Record<string, Wall> }>(page, ['walls'])).walls;

/**
 * A straight 30 cm wall at least 2 m long with no other wall, opening or device near its midpoint, and the
 * unit vector out of the face that points down the screen (or right, for a vertical wall).
 */
async function findWall(page: Page) {
  const walls = Object.values(await readWalls(page));
  const { openings, devices } = await readOpenFloor<{
    openings: Record<string, { wallId: string; offset: number; width: number }>;
    devices: Record<string, { placement: { at?: Pt; wallId?: string; offset?: number } }>;
  }>(page, ['openings', 'devices']);
  for (const w of walls) {
    const length = dist(w.a, w.b);
    const axis = Math.abs(w.a.x - w.b.x) < 1e-6 || Math.abs(w.a.y - w.b.y) < 1e-6;
    if (Math.abs(w.thickness - 0.3) > 1e-6 || length < 2 || !axis) continue;
    const mid = at(w.a, { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, 0.5);
    const clear =
      walls.every((o) => o.id === w.id || (dist(o.a, mid) > 0.6 && dist(o.b, mid) > 0.6)) &&
      Object.values(openings).every(
        (o) => o.wallId !== w.id || Math.abs(o.offset + o.width / 2 - length / 2) > o.width + 0.6,
      ) &&
      Object.values(devices).every(({ placement: p }) =>
        p.wallId === w.id
          ? Math.abs((p.offset ?? 0) - length / 2) > 0.6
          : !p.at || dist(p.at, mid) > 0.8,
      );
    if (!clear) continue;
    const left = { x: (w.b.y - w.a.y) / length, y: -(w.b.x - w.a.x) / length };
    const out = left.y > 0 || left.x > 0 ? left : { x: -left.x, y: -left.y };
    return { wall: w, mid, out, along: { x: -out.y, y: out.x } };
  }
  throw new Error('No 30 cm wall clear around its middle');
}

/** Adds a 10 cm wall parallel to `wall`, its near face `GAP` outside the face along `out`. */
async function addLineOutside(page: Page, wall: Wall, mid: Pt, out: Pt, along: Pt) {
  const centre = at(mid, out, wall.thickness / 2 + GAP + 0.05);
  const line: Wall = {
    id: 'plan-line',
    a: at(centre, along, -0.5),
    b: at(centre, along, 0.5),
    thickness: 0.1,
    provenance: { status: 'manual' },
  };
  await page.evaluate(
    async ([wallsUrl, modelUrl, editorUrl, added]) => {
      const { putWalls } = (await import(/* @vite-ignore */ wallsUrl)) as {
        putWalls: (floorId: string, walls: unknown[]) => unknown;
      };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: { getState(): { apply(edit: unknown): void } };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      modelStore.getState().apply(putWalls(editorStore.getState().floorId, [added]));
    },
    [WALLS, MODEL_STORE, EDITOR_STORE, line] as const,
  );
}

/** Where the face along `out` of `moved` lies, in metres along `out` from `wall`'s centre line. */
const faceAt = (wall: Wall, moved: Wall, out: Pt, side: 1 | -1) =>
  (moved.a.x - wall.a.x) * out.x + (moved.a.y - wall.a.y) * out.y + (side * moved.thickness) / 2;

/**
 * Zoomed in on a 30 cm wall with a thin wall drawn just outside it, in Tjocklek mode, drags the
 * thickness bar on a face onto that
 * wall's face: the thickness snaps to it, the panel shows it, the opposite face stays and undo
 * restores it in one step; the measurement and the snap show beside the bar while it is held. Then,
 * in `symmetricMode`, drags the bar (Tjocklek) or the move arrow (Flytta) with `symmetric` on: both
 * faces move. The press lands `offPx` pixels outside the handle's middle, as a fingertip does.
 */
async function thicknessFromFace(
  page: Page,
  input: Input,
  fy: number,
  symmetric: (go: () => Promise<void>) => Promise<void>,
  symmetricMode: 'thickness' | 'move',
  offPx = 0,
) {
  const { wall, mid, out, along } = await findWall(page);
  await zoomTo(page, mid, CLOSE, 0.5, fy);
  await input.tap((await worldToPage(page))(mid));
  expect(await readSelection(page)).toEqual([{ collection: 'walls', id: wall.id }]);
  await setWallHandleMode(page, 'thickness');
  await addLineOutside(page, wall, mid, out, along);
  const before = await readWalls(page);
  const toPage = await worldToPage(page);
  const bar = at(toPage(stackFacing(await faceStacks(page, wall.id), out).bar), out, offPx);
  // A few pixels past the target face: the snap pulls it back.
  const onto = at(bar, out, GAP * CLOSE + 4);

  // While held, the new thickness and what it snapped to show beside the bar.
  await input.drag(bar, onto, async () => {
    await expect.poll(() => handleLabels(page)).toEqual(['55,5 cm', 'Vägg']);
  });
  expect(await handleLabels(page)).toEqual([]);
  const moved = (await readWalls(page))[wall.id]!;
  expect(moved.thickness).toBeCloseTo(0.3 + GAP, 6);
  expect(faceAt(wall, moved, out, 1)).toBeCloseTo(0.15 + GAP, 6);
  expect(faceAt(wall, moved, out, -1)).toBeCloseTo(-0.15, 6);
  await expect(page.getByLabel('Tjocklek', { exact: true })).toHaveValue('0,555');
  await input.button('Ångra');
  expect(await readWalls(page)).toEqual(before);
  await expect(page.getByLabel('Tjocklek', { exact: true })).toHaveValue('0,3');

  if (symmetricMode === 'move') await setWallHandleMode(page, 'move');
  const stack = stackFacing(await faceStacks(page, wall.id), out);
  const grip = at(toPage(symmetricMode === 'move' ? stack.arrow : stack.bar), out, offPx);
  await symmetric(() => input.drag(grip, at(grip, out, 0.1 * CLOSE)));
  const both = (await readWalls(page))[wall.id]!;
  expect(both.thickness).toBeCloseTo(0.5, 6);
  expect(dist(both.a, wall.a)).toBeLessThan(1e-9);
  expect(faceAt(wall, both, out, -1)).toBeCloseTo(-0.25, 6);
  await input.button('Ångra');
  expect(await readWalls(page)).toEqual(before);
}

test('dragging a thickness bar matches a wall’s thickness to a line; Shift on a move arrow moves both faces', async ({
  page,
}) => {
  await openSynthetic(page, 'small');
  await thicknessFromFace(
    page,
    mouse(page),
    0.5,
    async (go) => {
      await page.keyboard.down('Shift');
      await go();
      await page.keyboard.up('Shift');
    },
    'move',
  );
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a thickness bar changes the thickness with a finger; the toggle makes it symmetric', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    const toggle = page.getByLabel('Symmetrisk tjocklek');
    // Above the bottom sheet that opens for the selected wall.
    // 7 px out from the bar's middle.
    await thicknessFromFace(
      page,
      await finger(page),
      0.2,
      async (go) => {
        await toggle.tap();
        await expect(toggle).toBeChecked();
        await go();
      },
      'thickness',
      7,
    );
  });
});
