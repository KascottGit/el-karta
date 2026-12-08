import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, worldToPage, type Pt } from './app-modules';
import { openNewProjectEditor, openSynthetic, selectTool } from './editor';
import { fingerDrag } from './input';
import { clearOfOverlays, expectStableViewport } from './layout';
import { handleLabels } from './walls-view';

interface Frame {
  offset: Pt;
  rotation: number;
}

/** Where the upper floor really lies: it is drawn turned by 30° and shifted against Plan 1. */
const TRUE_FRAME: Frame = { offset: { x: 3, y: -2 }, rotation: 30 };
const CORNERS: Pt[] = [
  { x: 0, y: 0 },
  { x: 8, y: 0 },
  { x: 8, y: 5 },
  { x: 0, y: 5 },
];

const rad = (deg: number) => (deg * Math.PI) / 180;
const toBuilding = (f: Frame | undefined, p: Pt): Pt => {
  if (!f) return p;
  const c = Math.cos(rad(f.rotation));
  const s = Math.sin(rad(f.rotation));
  return { x: f.offset.x + c * p.x - s * p.y, y: f.offset.y + s * p.x + c * p.y };
};
const fromBuilding = (f: Frame, p: Pt): Pt => {
  const c = Math.cos(rad(-f.rotation));
  const s = Math.sin(rad(-f.rotation));
  const d = { x: p.x - f.offset.x, y: p.y - f.offset.y };
  return { x: c * d.x - s * d.y, y: s * d.x + c * d.y };
};
/** The upper floor's drawing of Plan 1's corners, `scale` times their true size. */
const drawn = (scale = 1) =>
  CORNERS.map((p) => {
    const q = fromBuilding(TRUE_FRAME, p);
    return { x: q.x * scale, y: q.y * scale };
  });
const DRAWN = drawn();

/**
 * Replaces a floor's drawing (the open one, or the one `above` it) with walls along a closed
 * outline through `corners`, and drops every connection, so nothing refers to the old walls.
 */
const drawOutline = (page: Page, corners: Pt[], above = false) =>
  page.evaluate(
    async ([modelUrl, editorUrl, points, onFloorAbove]) => {
      type Floor = { sortOrder: number; data: Record<string, unknown> };
      type Draft = { floors: Record<string, Floor>; project: { data: Record<string, unknown> } };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: { getState(): { model: Draft; apply(edit: (draft: Draft) => void): void } };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const open = editorStore.getState().floorId;
      const { floors } = modelStore.getState().model;
      const floorId = onFloorAbove
        ? Object.keys(floors).find((id) => floors[id]!.sortOrder > floors[open]!.sortOrder)!
        : open;
      const walls = Object.fromEntries(
        points.map((a, i) => {
          const id = crypto.randomUUID();
          const b = points[(i + 1) % points.length]!;
          return [id, { id, a, b, thickness: 0.2, provenance: { status: 'manual' } }];
        }),
      );
      modelStore.getState().apply((draft) => {
        for (const floor of Object.values(draft.floors)) floor.data['connections'] = {};
        draft.project.data['crossFloorConnections'] = {};
        Object.assign(draft.floors[floorId]!.data, {
          walls,
          openings: {},
          rooms: {},
          zones: {},
          devices: {},
        });
      });
    },
    [MODEL_STORE, EDITOR_STORE, corners, above] as const,
  );

/** The open floor's placement and elevation. */
const readPlacement = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<string, { data: { placement?: Frame; elevation: number } }>;
            };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const { data } = modelStore.getState().model.floors[editorStore.getState().floorId]!;
      return { placement: data.placement ?? null, elevation: data.elevation };
    },
    [MODEL_STORE, EDITOR_STORE] as const,
  );

/** Shows plan x −3…10 and y −4…7 above the sheet. */
const frameView = (page: Page) =>
  page.evaluate(async (url) => {
    const { editorStore } = (await import(/* @vite-ignore */ url)) as {
      editorStore: {
        getState(): { setViewport(v: { x: number; y: number; scale: number }): void };
      };
    };
    editorStore.getState().setViewport({ x: 20 + 3 * 28, y: 40 + 4 * 28, scale: 28 });
  }, EDITOR_STORE);

const near = (p: Pt): Pt => ({ x: p.x + 0.15, y: p.y - 0.1 });

test('on a phone, a floor drawn turned and shifted is aligned to the floor below by two corner pairs, undone in one step and kept after reload', async ({
  browser,
}) => {
  const run = randomUUID().slice(0, 8);
  const page = await (
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
  ).newPage();
  await openNewProjectEditor(page, {
    email: `align-${run}@test.local`,
    project: `E2E-linjera ${run}`,
  });
  await drawOutline(page, CORNERS);

  await page.getByRole('link', { name: 'Till projektet' }).tap();
  await page.getByRole('button', { name: 'Lägg till våning' }).tap();
  await page.getByRole('link', { name: /Plan 2/ }).tap();
  await expect(page.getByRole('heading', { name: 'Plan 2', exact: true })).toBeVisible();
  await drawOutline(page, DRAWN);
  const floorUrl = page.url();

  await selectTool(page, 'Linjera våning');
  const panel = page.getByRole('region', { name: 'Linjera våning' });
  await expect(panel.getByLabel('Referensvåning')).toHaveValue(/.+/);
  await expect(panel).toContainText('Mot Plan 1');
  await frameView(page);
  const toPage = await worldToPage(page);
  const clear = await clearOfOverlays(page);
  const taps = [DRAWN[0]!, CORNERS[0]!, DRAWN[2]!, CORNERS[2]!].map((p) => toPage(near(p)));
  for (const at of taps) expect(clear(at)).toBe(true);
  const unaligned = await readPlacement(page);

  await expectStableViewport(page, async (check) => {
    await expect(panel).toContainText('Tryck på punkt 1 på den här våningen.');
    await page.touchscreen.tap(taps[0]!.x, taps[0]!.y);
    await expect(panel).toContainText('Tryck på samma punkt 1 på referensvåningen.');
    await page.touchscreen.tap(taps[1]!.x, taps[1]!.y);
    await page.touchscreen.tap(taps[2]!.x, taps[2]!.y);
    await check('after three picks');
    await page.touchscreen.tap(taps[3]!.x, taps[3]!.y);
    await expect(panel).toContainText('Vrids 30');
    await expect(panel).not.toContainText('skalor stämmer inte');
    const level = panel.getByLabel('Golvnivå');
    // The elevation is its own edit, saved on commit like any field.
    await level.fill('3,1');
    await level.press('Enter');
    await expect.poll(async () => (await readPlacement(page)).elevation).toBe(3.1);
    await panel.getByRole('button', { name: 'Sätt ovanpå referensen' }).tap();
    // Plan 2 starts on top of Plan 1.
    await expect.poll(async () => (await readPlacement(page)).elevation).toBe(unaligned.elevation);
    await level.fill('3,1');
    await level.press('Enter');
    await expect.poll(async () => (await readPlacement(page)).elevation).toBe(3.1);
    await panel.getByRole('button', { name: 'Linjera', exact: true }).tap();
    await expect(panel).toContainText('Våningen är linjerad.');
  });

  const { placement, elevation } = await readPlacement(page);
  const aligned = placement!;
  expect(elevation).toBe(3.1);
  expect(aligned.rotation).toBeCloseTo(TRUE_FRAME.rotation, 6);
  expect(aligned.offset.x).toBeCloseTo(TRUE_FRAME.offset.x, 6);
  expect(aligned.offset.y).toBeCloseTo(TRUE_FRAME.offset.y, 6);
  // The underlay's corners now lie on this floor's.
  DRAWN.forEach((p, i) => {
    const there = toBuilding(aligned, p);
    expect(Math.hypot(there.x - CORNERS[i]!.x, there.y - CORNERS[i]!.y)).toBeLessThan(1e-6);
  });

  await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
  // One step back undoes the alignment; the elevation was an edit of its own.
  await expect
    .poll(() => readPlacement(page))
    .toEqual({ placement: unaligned.placement, elevation: 3.1 });
  await page.getByRole('button', { name: 'Gör om', exact: true }).tap();
  await expect.poll(async () => (await readPlacement(page)).placement).toEqual(aligned);

  await expect(page.getByRole('status').filter({ hasText: 'Sparat' })).toBeVisible({
    timeout: 15_000,
  });
  await page.reload();
  await expect(page).toHaveURL(floorUrl);
  await expect(page.getByRole('heading', { name: 'Plan 2', exact: true })).toBeVisible();
  await expect.poll(async () => (await readPlacement(page)).placement).toEqual(aligned);
});

/** The open floor's wall ends `a`, in the building. */
const placedCorners = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: { floors: Record<string, { data: { walls: object; placement?: Frame } }> };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const { data } = modelStore.getState().model.floors[editorStore.getState().floorId]!;
      return {
        placement: data.placement,
        ends: Object.values(data.walls as Record<string, { a: Pt }>).map((w) => w.a),
      };
    },
    [MODEL_STORE, EDITOR_STORE] as const,
  );

test('a floor drawn 5 % too small shows the scale difference, and rescaling it aligns it within a millimetre', async ({
  page,
}) => {
  await openSynthetic(page, 'small');
  // The ground floor is open; it is aligned to the floor above, its default reference.
  const small = drawn(1 / 1.05);
  await drawOutline(page, CORNERS, true);
  await drawOutline(page, small);
  await selectTool(page, 'Linjera våning');
  const panel = page.getByRole('region', { name: 'Linjera våning' });
  await frameView(page);
  const toPage = await worldToPage(page);
  for (const p of [small[0]!, CORNERS[0]!, small[2]!, CORNERS[2]!]) {
    const at = toPage(near(p));
    await page.mouse.click(at.x, at.y);
  }
  await expect(panel).toContainText('Avstånden skiljer sig med 5 %');
  await expect(panel.getByRole('button', { name: 'Linjera ändå' })).toBeVisible();
  const before = await readPlacement(page);
  await panel.getByRole('button', { name: 'Skala om denna våning' }).click();

  const { placement, ends } = await placedCorners(page);
  for (const corner of CORNERS) {
    const nearest = Math.min(
      ...ends.map((p) => {
        const there = toBuilding(placement, p);
        return Math.hypot(there.x - corner.x, there.y - corner.y);
      }),
    );
    expect(nearest).toBeLessThan(0.001);
  }

  await page.getByRole('button', { name: 'Ångra', exact: true }).click();
  await expect.poll(() => readPlacement(page)).toEqual(before);
});

test('on a phone, dragging the underlay snaps its corners onto this floor’s, turning it rotates the floor, and each drag undoes in one step', async ({
  browser,
}) => {
  const page = await (
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
  ).newPage();
  await openSynthetic(page, 'small');
  // The ground floor is drawn 50 cm right and 30 cm down of the floor above, its reference.
  const shift = { x: 0.5, y: 0.3 };
  const here = CORNERS.map((p) => ({ x: p.x + shift.x, y: p.y + shift.y }));
  await drawOutline(page, CORNERS, true);
  await drawOutline(page, here);
  await selectTool(page, 'Linjera våning');
  await frameView(page);
  const toPage = await worldToPage(page);
  const clear = await clearOfOverlays(page);
  const cdp = await page.context().newCDPSession(page);
  // The move arrow sits on the centre of the underlay's bounds; the drag ends 10 cm off.
  const grab = toPage({ x: 4, y: 2.5 });
  const drop = toPage({ x: 4 + shift.x + 0.1, y: 2.5 + shift.y - 0.08 });
  expect(clear(grab) && clear(drop)).toBe(true);

  let labels: string[] = [];
  await expectStableViewport(page, async (check) => {
    await fingerDrag(cdp, grab, drop, async () => {
      labels = await handleLabels(page);
      await check('while dragging the underlay');
    });
  });
  expect(labels).toEqual(['58,3 cm', 'Hörn']);
  const moved = (await readPlacement(page)).placement!;
  expect(moved.rotation).toBe(0);
  expect(moved.offset.x).toBeCloseTo(-shift.x, 9);
  expect(moved.offset.y).toBeCloseTo(-shift.y, 9);
  here.forEach((p, i) => {
    const there = toBuilding(moved, p);
    expect(Math.hypot(there.x - CORNERS[i]!.x, there.y - CORNERS[i]!.y)).toBeLessThan(1e-9);
  });
  await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
  await expect.poll(async () => (await readPlacement(page)).placement).toBeNull();

  // The knob is 56 px above the centre; turned 30° clockwise about it.
  const centre = toPage({ x: 4, y: 2.5 });
  const knob = { x: centre.x, y: centre.y - 56 };
  const turned = { x: centre.x + 100 * Math.sin(rad(30)), y: centre.y - 100 * Math.cos(rad(30)) };
  expect(clear(knob) && clear(turned)).toBe(true);
  await expectStableViewport(page, async () => {
    await fingerDrag(cdp, knob, turned);
  });
  const rotated = (await readPlacement(page)).placement!;
  expect(rotated.rotation).toBeCloseTo(-30, 0);
  // Whole 0,1° steps.
  expect(Math.abs(rotated.rotation * 10 - Math.round(rotated.rotation * 10))).toBeLessThan(1e-6);
  await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
  await expect.poll(async () => (await readPlacement(page)).placement).toBeNull();
});
