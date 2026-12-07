import { expect, test, type Page } from '@playwright/test';
import {
  EDITOR_STORE,
  MODEL_STORE,
  readOpenFloor,
  readSelection,
  worldToPage,
  type Pt,
} from './app-modules';
import { openSynthetic, selectTool } from './editor';
import { expectStableViewport } from './layout';

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

interface FloorSnapshot {
  walls: Record<string, { id: string; a: Pt; b: Pt; thickness: number }>;
  rooms: Record<string, { id: string }>;
  openings: Record<string, { id: string; wallId: string; kind: string }>;
  devices: Record<string, { id: string; type: string; placement: { kind: string } }>;
}
const readFloor = (page: Page) =>
  readOpenFloor<FloorSnapshot>(page, ['walls', 'rooms', 'openings', 'devices']);

const sheet = (page: Page) => page.getByRole('region', { name: 'Egenskaper', exact: true });

const PX_PER_METRE = 60;

/** Zooms to `PX_PER_METRE` with `at` in the middle across and a quarter of the way down. */
const viewAt = (page: Page, at: Pt) =>
  page.evaluate(
    async ([url, point, scale]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: {
          getState(): {
            size: { width: number; height: number };
            setViewport(v: { x: number; y: number; scale: number }): void;
          };
        };
      };
      const editor = editorStore.getState();
      editor.setViewport({
        x: editor.size.width / 2 - point.x * scale,
        y: editor.size.height / 4 - point.y * scale,
        scale,
      });
    },
    [EDITOR_STORE, at, PX_PER_METRE] as const,
  );

/**
 * The page neither scrolls sideways nor is zoomed, and nothing in the sheet sticks out past its
 * sides (its own scroll box would hide that from the page). Visually hidden inputs are skipped.
 */
async function expectFits(page: Page, label: string) {
  const fit = await page.evaluate(() => {
    const scroller = document.scrollingElement!;
    const sheet = document.querySelector('[aria-label="Egenskaper"]');
    const bounds = sheet?.getBoundingClientRect();
    const boxes = sheet
      ? [...sheet.querySelectorAll('*')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 1 && r.height > 1)
      : [];
    return {
      page: scroller.scrollWidth - window.innerWidth,
      zoom: window.visualViewport?.scale ?? 1,
      sheet: bounds
        ? Math.round(
            Math.max(0, ...boxes.flatMap((r) => [r.right - bounds.right, bounds.left - r.left])),
          )
        : 0,
    };
  });
  expect(fit, label).toEqual({ page: 0, zoom: 1, sheet: 0 });
}

/** Every control in the sheet's panels is at least 44 px tall: inputs, selects, buttons. */
async function expectTouchSized(page: Page, label: string) {
  const small = await sheet(page)
    .locator('[data-slot="panel-section"]')
    .locator('input:not([type="range"]):not([role="switch"]), select, button')
    .evaluateAll((els) =>
      els
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => ({
          name: el.getAttribute('aria-label') ?? el.textContent,
          h: el.getBoundingClientRect().height,
        }))
        .filter((c) => c.h < 43.5),
    );
  // A switch is a knob in a 44 px row; the row is its target.
  expect(small, label).toEqual([]);
}

const CORE = `/@fs${new URL('../../../packages/core/src/index.ts', import.meta.url).pathname}`;

/** Gives the open floor a scale the AI estimated, which shows the "Uppskattad skala" notice. */
const estimateScale = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl, coreUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: { getState(): { apply(edit: unknown): void } };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const { setScale } = (await import(/* @vite-ignore */ coreUrl)) as {
        setScale: (floorId: string, scale: { source: string; metresPerPixel: number }) => unknown;
      };
      modelStore
        .getState()
        .apply(
          setScale(editorStore.getState().floorId, { source: 'ai_estimate', metresPerPixel: 0.01 }),
        );
    },
    [MODEL_STORE, EDITOR_STORE, CORE] as const,
  );

/** Selects one item, or nothing, as a tap would. */
const selectItem = (page: Page, item: { collection: string; id: string } | null) =>
  page.evaluate(
    async ([url, selected]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: { getState(): { select(items: unknown[]): void } };
      };
      editorStore.getState().select(selected ? [selected] : []);
    },
    [EDITOR_STORE, item] as const,
  );

const added = <T extends { id: string }>(before: Record<string, T>, after: Record<string, T>) =>
  Object.values(after).filter((item) => !(item.id in before));

/** A 4 × 3 m room to the right of everything on the floor, in plan metres. */
async function emptySpot(page: Page) {
  const { walls } = await readFloor(page);
  const ends = Object.values(walls).flatMap((w) => [w.a, w.b]);
  const x = Math.max(...ends.map((p) => p.x)) + 4;
  const y = Math.min(...ends.map((p) => p.y));
  return [
    { x, y },
    { x: x + 4, y },
    { x: x + 4, y: y + 3 },
    { x, y: y + 3 },
  ] as const;
}

test.describe('panels on a phone', () => {
  test.use(phone);

  test('trace a room, add a door and place an outlet without zooming or scrolling the page sideways', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    const corners = await emptySpot(page);
    const [a, b, c, d] = corners;
    await viewAt(page, { x: (a.x + b.x) / 2, y: a.y });
    const toPage = await worldToPage(page);
    await expectFits(page, 'opened');

    await expectStableViewport(page, async (check) => {
      // Walls: the tool's panel heads the sheet with its hint; four corners, back to the first, done.
      const before = await readFloor(page);
      await selectTool(page, 'Vägg');
      const tool = sheet(page).getByRole('region', { name: 'Nya väggar' });
      await expect(tool).toBeVisible();
      await expect(tool.getByRole('note')).toContainText('Tryck för att sätta ut hörn');
      await expectFits(page, 'wall tool');
      for (const p of [a, b, c, d, a]) {
        const at = toPage(p);
        await page.touchscreen.tap(at.x, at.y);
      }
      const first = toPage(a);
      await page.touchscreen.tap(first.x + 2, first.y + 2);
      await expect
        .poll(async () => added(before.walls, (await readFloor(page)).walls).length)
        .toBe(4);
      await check('walls drawn');

      // The room between them.
      await selectTool(page, 'Fyll rum mellan väggar');
      const inside = toPage({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 });
      await page.touchscreen.tap(inside.x, inside.y);
      await expect
        .poll(async () => added(before.rooms, (await readFloor(page)).rooms).length)
        .toBe(1);
      await expectFits(page, 'room filled');

      // A door in the top wall.
      await selectTool(page, 'Dörr');
      await expect(sheet(page).getByRole('region', { name: 'Ny dörr' })).toBeVisible();
      await expectFits(page, 'door tool');
      const top = toPage({ x: (a.x + b.x) / 2, y: a.y });
      await page.touchscreen.tap(top.x, top.y);
      await expect
        .poll(async () => added(before.openings, (await readFloor(page)).openings))
        .toMatchObject([{ kind: 'door' }]);

      // An outlet on the inside of the left wall.
      await selectTool(page, 'Elenhet');
      const power = sheet(page).getByRole('region', { name: 'Ny elenhet' });
      await expect(power.getByLabel('Typ')).toHaveValue('outlet');
      await expectFits(page, 'power tool');
      const wall = added(before.walls, (await readFloor(page)).walls).find(
        (w) => Math.abs(w.a.x - a.x) < 0.01 && Math.abs(w.b.x - a.x) < 0.01,
      )!;
      const face = toPage({ x: a.x + wall.thickness / 2 + 0.1, y: (a.y + d.y) / 2 });
      await page.touchscreen.tap(face.x, face.y);
      const [outlet] = added(before.devices, (await readFloor(page)).devices);
      expect(outlet).toMatchObject({ type: 'outlet', placement: { kind: 'wall' } });
      await expect(sheet(page).getByRole('region', { name: 'Vägguttag' })).toBeVisible();
      await sheet(page).getByRole('button', { name: 'Ändra panelens storlek' }).tap();
      await sheet(page).getByRole('button', { name: 'Ändra panelens storlek' }).tap();
      await expect(sheet(page)).toHaveAttribute('data-snap', 'full');
      await expectFits(page, 'outlet panel in full');
      await expectTouchSized(page, 'outlet panel');
      await check('outlet placed');
    });
  });

  test('a selected wall shows its title, summary, delete and deselect at peek, and they work', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    const corners = await emptySpot(page);
    const [a, b] = corners;
    await viewAt(page, { x: (a.x + b.x) / 2, y: a.y });
    const toPage = await worldToPage(page);
    await selectTool(page, 'Vägg');
    for (const p of [a, b]) {
      const at = toPage(p);
      await page.touchscreen.tap(at.x, at.y);
    }
    const end = toPage(b);
    await page.touchscreen.tap(end.x + 2, end.y + 2);
    const { walls } = await readFloor(page);
    const count = Object.keys(walls).length;

    await selectTool(page, 'Markera');
    const mid = toPage({ x: (a.x + b.x) / 2, y: a.y });
    const select = async () => {
      await page.touchscreen.tap(mid.x, mid.y);
      await expect.poll(async () => (await readSelection(page)).length).toBe(1);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
    };
    await select();

    // Everything in the header lies inside the sheet at peek.
    const peek = (await sheet(page).boundingBox())!;
    const panel = sheet(page).getByRole('region', { name: 'Vägg', exact: true });
    const header = panel.locator('header');
    await expect(header.getByRole('heading', { name: 'Vägg' })).toBeVisible();
    await expect(header).toContainText(/4,00 m · \d+ cm · \d,\d\d m hög/);
    const remove = header.getByRole('button', { name: 'Ta bort väggen' });
    const deselect = header.getByRole('button', { name: 'Avmarkera' });
    for (const target of [header, remove, deselect]) {
      const box = (await target.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(peek.y);
      expect(box.y + box.height).toBeLessThanOrEqual(peek.y + peek.height);
    }
    await expectFits(page, 'wall at peek');

    // Another selection starts the sheet's contents at the top, so its header shows at peek.
    const scrolled = () =>
      sheet(page).evaluate((el) => el.querySelector(':scope > div')!.scrollTop);
    await sheet(page).evaluate((el) => {
      el.querySelector(':scope > div')!.scrollTo({ top: 120 });
    });
    expect(await scrolled()).toBeGreaterThan(0);
    const [selected] = await readSelection(page);
    const other = Object.keys(walls).find((id) => id !== selected!.id)!;
    await selectItem(page, { collection: 'walls', id: other });
    await expect.poll(scrolled).toBe(0);
    await select();

    // Fields: length, thickness and height side by side; the toggles are rows.
    await sheet(page).getByRole('button', { name: 'Ändra panelens storlek' }).tap();
    await sheet(page).getByRole('button', { name: 'Ändra panelens storlek' }).tap();
    const fields = ['Längd', 'Tjocklek', 'Höjd'].map((name) =>
      panel.getByLabel(name, { exact: true }),
    );
    const tops = await Promise.all(fields.map(async (f) => (await f.boundingBox())!.y));
    expect(new Set(tops).size).toBe(1);
    await expect(panel.getByRole('switch', { name: 'Symmetrisk tjocklek' })).toBeVisible();
    await expectFits(page, 'wall in full');
    await expectTouchSized(page, 'wall panel');

    await deselect.tap();
    expect(await readSelection(page)).toEqual([]);
    await expect(sheet(page)).toHaveCount(0);

    await select();
    await remove.tap();
    await expect
      .poll(async () => Object.keys((await readFloor(page)).walls).length)
      .toBe(count - 1);
    expect(await readSelection(page)).toEqual([]);
    await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
    await expect.poll(async () => Object.keys((await readFloor(page)).walls).length).toBe(count);
  });

  test('a selected wall’s header is the one at peek while notices show too', async ({ page }) => {
    await openSynthetic(page, 'small');
    await estimateScale(page);
    const notice = page.getByRole('status', { name: 'Uppskattad skala – kontrollera ett mått' });
    await expect(notice).toBeVisible();
    const [a, b] = await emptySpot(page);
    await viewAt(page, { x: (a.x + b.x) / 2, y: a.y });
    const toPage = await worldToPage(page);
    await selectTool(page, 'Vägg');
    for (const p of [a, b]) {
      const at = toPage(p);
      await page.touchscreen.tap(at.x, at.y);
    }
    const end = toPage(b);
    await page.touchscreen.tap(end.x + 2, end.y + 2);
    await selectTool(page, 'Markera');
    const mid = toPage({ x: (a.x + b.x) / 2, y: a.y });
    await page.touchscreen.tap(mid.x, mid.y);
    await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
    await expect(sheet(page).locator(notice)).toHaveCount(1);

    const peek = (await sheet(page).boundingBox())!;
    const header = sheet(page).getByRole('region', { name: 'Vägg', exact: true }).locator('header');
    for (const target of [
      header,
      header.getByRole('button', { name: 'Ta bort väggen' }),
      header.getByRole('button', { name: 'Avmarkera' }),
    ]) {
      const box = (await target.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(peek.y);
      expect(box.y + box.height).toBeLessThanOrEqual(peek.y + peek.height);
    }
    expect((await notice.boundingBox())!.y).toBeGreaterThan(peek.y + peek.height);
  });

  test('a dismissed hint stays away', async ({ page }) => {
    await openSynthetic(page, 'small');
    await selectTool(page, 'Vägg');
    const hint = sheet(page).getByRole('note');
    await expect(hint).toContainText('Tryck för att sätta ut hörn');
    await hint.getByRole('button', { name: 'Dölj tipset' }).tap();
    await expect(hint).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('floor-editor-canvas').locator('canvas').first()).toBeVisible();
    await selectTool(page, 'Vägg');
    await expect(sheet(page).getByRole('region', { name: 'Nya väggar' })).toBeVisible();
    await expect(sheet(page).getByRole('note')).toHaveCount(0);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`panel screenshots in the ${colorScheme} theme`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme });
      await openSynthetic(page, 'small');
      const [a, b, c] = await emptySpot(page);
      await viewAt(page, { x: (a.x + b.x) / 2, y: a.y });
      const toPage = await worldToPage(page);
      const full = async () => {
        const handle = sheet(page).getByRole('button', { name: 'Ändra panelens storlek' });
        await handle.tap();
        await handle.tap();
        await expect(sheet(page)).toHaveAttribute('data-snap', 'full');
      };
      const settled = (height: number) =>
        expect
          .poll(async () => Math.round((await sheet(page).boundingBox())?.height ?? 0))
          .toBe(height);
      const shot = async (name: string) => {
        await page.waitForTimeout(300);
        await expectFits(page, name);
        await page.screenshot({ path: testInfo.outputPath(`panel-${name}-${colorScheme}.png`) });
      };

      await selectTool(page, 'Vägg');
      for (const p of [a, b, c]) {
        const at = toPage(p);
        await page.touchscreen.tap(at.x, at.y);
      }
      const end = toPage(c);
      await page.touchscreen.tap(end.x + 2, end.y + 2);
      await full();
      await shot('wall-tool');

      await selectTool(page, 'Markera');
      const mid = toPage({ x: (a.x + b.x) / 2, y: a.y });
      await page.touchscreen.tap(mid.x, mid.y);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
      await shot('wall-peek');
      await full();
      await shot('wall-full');

      // Clear of the selected wall's handles at its middle.
      const quarter = toPage({ x: a.x + 1, y: a.y });
      await selectTool(page, 'Dörr');
      await settled(96);
      await page.touchscreen.tap(quarter.x, quarter.y);
      await selectTool(page, 'Markera');
      await settled(96);
      await page.touchscreen.tap(quarter.x, quarter.y);
      await expect(sheet(page).getByRole('region', { name: 'Dörr', exact: true })).toBeVisible();
      await full();
      await shot('door');

      await sheet(page).getByRole('button', { name: 'Avmarkera' }).tap();
      await selectTool(page, 'Elenhet');
      await full();
      await shot('power-tool');
      await selectTool(page, 'Rutnät');
      await full();
      await shot('grid');

      for (const [tool, name] of [
        ['Rita rum', 'area-tool'],
        ['Bakgrund', 'background'],
        ['Skala', 'scale'],
        ['Foton', 'photos'],
        ['Granska förslag', 'suggestions'],
      ] as const) {
        await selectTool(page, tool);
        await full();
        await shot(name);
      }

      // A room of the plan, then a piece of furniture placed inside the new walls.
      const { rooms } = await readFloor(page);
      await selectItem(page, { collection: 'rooms', id: Object.keys(rooms)[0]! });
      await full();
      await shot('room');
      await selectItem(page, null);
      await selectTool(page, 'Möbel');
      await settled(96);
      const inside = toPage({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 });
      await page.touchscreen.tap(inside.x, inside.y);
      await expect(sheet(page).getByRole('region', { name: 'Ny möbel' })).toBeVisible();
      await expect.poll(async () => (await readSelection(page)).length).toBe(1);
      await full();
      await shot('furniture');
    });
  }
});
