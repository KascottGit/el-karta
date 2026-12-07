import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { readEditor, readOpenFloor, readSelection, worldToPage, type Pt } from './app-modules';
import {
  longPress,
  openSynthetic,
  registeredTools,
  runAction,
  selectTool,
  toolbar,
} from './editor';
import { touch } from './input';
import { expectStableViewport } from './layout';

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

type Walls = Record<string, { id: string; a: Pt; b: Pt }>;
const readWalls = async (page: Page) =>
  (await readOpenFloor<{ walls: Walls }>(page, ['walls'])).walls;

const sheet = (page: Page) => page.getByRole('region', { name: 'Egenskaper', exact: true });
const groupButton = (page: Page, name: string) =>
  toolbar(page).getByRole('button', { name, exact: true });

/** Taps walls, at a third of their length, from the middle of the canvas out, until one is selected. */
async function selectAWall(page: Page): Promise<Pt> {
  const box = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
  const toPage = await worldToPage(page);
  const centre = { x: box.x + box.width / 2, y: box.y + box.height * 0.4 };
  const points = Object.values(await readWalls(page))
    .map((w) => toPage({ x: w.a.x + (w.b.x - w.a.x) / 3, y: w.a.y + (w.b.y - w.a.y) / 3 }))
    .filter((p) => p.y > box.y + 40 && p.y < box.y + box.height * 0.45)
    .sort(
      (p, q) =>
        Math.hypot(p.x - centre.x, p.y - centre.y) - Math.hypot(q.x - centre.x, q.y - centre.y),
    );
  for (const at of points) {
    await page.touchscreen.tap(at.x, at.y);
    const selection = await readSelection(page);
    if (selection.length === 1 && selection[0]!.collection === 'walls') return at;
  }
  throw new Error('No wall could be selected');
}

/** Drags the sheet's grab handle slowly to `height` px, pausing before release so it settles there. */
async function dragSheet(page: Page, cdp: CDPSession, height: number) {
  const handle = sheet(page).getByRole('button', { name: 'Ändra panelens storlek' });
  const box = (await handle.boundingBox())!;
  const current = (await sheet(page).boundingBox())!.height;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const to = { x: from.x, y: from.y - (height - current) };
  await touch(cdp, 'touchStart', [from]);
  const steps = 20;
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', [{ x: from.x, y: from.y + ((to.y - from.y) * i) / steps }]);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(100);
  await touch(cdp, 'touchMove', [to]);
  await touch(cdp, 'touchEnd', []);
}

test.describe('the editor on a phone', () => {
  test.use(phone);

  test('every registered tool is reachable with at most two gestures: taps, or a long press and a tap', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    const tools = await registeredTools(page);
    expect(tools.length).toBeGreaterThan(10);
    const bar = toolbar(page);
    await expect(bar.getByRole('button')).toHaveText([
      'Välj',
      'Väggar',
      'Öppningar',
      'Rum',
      'Enheter',
      'Mer',
    ]);

    for (const tool of tools) {
      await groupButton(page, 'Välj').tap();
      await expect.poll(async () => (await readEditor(page)).tool).toBe('select');
      const gestures = await selectTool(page, tool.name);
      if (tool.id !== 'select') expect.soft(gestures, tool.name).toBeGreaterThan(0);
      expect.soft(gestures, tool.name).toBeLessThanOrEqual(2);
      expect((await readEditor(page)).tool, tool.name).toBe(tool.id);
      await expect(page.getByRole('menu')).toHaveCount(0);
      const shown = groupButton(page, tool.bar ? tool.groupName : 'Mer');
      await expect(shown).toHaveAttribute('aria-pressed', 'true');
      if (tool.bar) await expect(shown).toHaveAttribute('data-tool', tool.id);
    }

    // A group remembers its last tool; a second tap on its button lists the group's tools.
    await groupButton(page, 'Välj').tap();
    const openings = groupButton(page, 'Öppningar');
    await expect(openings).toHaveAttribute('data-tool', 'passage');
    await openings.tap();
    expect((await readEditor(page)).tool).toBe('passage');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await openings.tap();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitemradio')).toHaveText(['Dörr', 'Fönster', 'Passage']);
    await expect(menu.getByRole('menuitemradio', { name: 'Passage' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await menu.getByRole('menuitemradio', { name: 'Dörr' }).tap();
    expect((await readEditor(page)).tool).toBe('door');
    await expect(openings).toHaveAttribute('data-tool', 'door');

    // Toasts clear the bottom toolbar.
    expect(
      await page.evaluate(() => document.documentElement.style.getPropertyValue('--toast-offset')),
    ).toContain('3.5rem');
  });

  test('a selected wall opens the sheet at peek below it; resizing the sheet never moves the canvas', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    await expect(sheet(page)).toHaveCount(0);
    const cdp = await page.context().newCDPSession(page);
    const canvas = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
    const toolbarBox = (await toolbar(page).boundingBox())!;
    expect(toolbarBox.y).toBeGreaterThanOrEqual(canvas.y + canvas.height - 1);
    expect(toolbarBox.height).toBe(56);

    await expectStableViewport(page, async (check) => {
      const at = await selectAWall(page);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
      await expect(sheet(page).getByRole('region', { name: 'Vägg' })).toBeVisible();
      const peek = (await sheet(page).boundingBox())!;
      expect(peek.y).toBeGreaterThan(at.y);
      expect(peek.y + peek.height).toBeCloseTo(canvas.y + canvas.height, 0);
      await check('sheet at peek');

      const area = canvas.height;
      await dragSheet(page, cdp, area / 2);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'half');
      await check('sheet at half');
      await dragSheet(page, cdp, area - 112);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'full');
      await check('sheet at full');
      await dragSheet(page, cdp, 96);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
      await check('sheet back at peek');

      // A tap on the grab handle steps through the heights.
      const handle = sheet(page).getByRole('button', { name: 'Ändra panelens storlek' });
      await handle.tap();
      await expect(sheet(page)).toHaveAttribute('data-snap', 'half');
      await check('sheet stepped to half');
      // Tapping the wall that is already selected keeps the sheet where it is.
      await page.touchscreen.tap(at.x, at.y);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'half');

      // A checkbox brings up no keyboard, so it leaves the sheet as it is; a text field opens it in full.
      await sheet(page).getByLabel('Symmetrisk tjocklek').tap();
      await expect(sheet(page).getByLabel('Symmetrisk tjocklek')).toBeChecked();
      await expect(sheet(page)).toHaveAttribute('data-snap', 'half');
      await sheet(page).getByLabel('Längd').tap();
      await expect(sheet(page)).toHaveAttribute('data-snap', 'full');
      await check('sheet in full for typing');
      await page.getByTestId('floor-editor-canvas').tap({ position: { x: 4, y: 4 } });
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
    });
    expect(await readSelection(page)).toEqual([]);
  });

  test('undo and redo from the floating buttons, delete from "Mer"', async ({ page }) => {
    await openSynthetic(page, 'small');
    const undo = page.getByRole('button', { name: 'Ångra', exact: true });
    const redo = page.getByRole('button', { name: 'Gör om', exact: true });
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    const canvas = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
    const undoBox = (await undo.boundingBox())!;
    expect(undoBox.width).toBeGreaterThanOrEqual(44);
    expect(undoBox.y).toBeLessThan(canvas.y + 60);
    expect(undoBox.x).toBeGreaterThan(canvas.x + canvas.width - 60);

    const before = Object.keys(await readWalls(page)).length;
    await selectAWall(page);
    await runAction(page, 'Ta bort markerade');
    await expect.poll(async () => Object.keys(await readWalls(page)).length).toBe(before - 1);
    await undo.tap();
    await expect.poll(async () => Object.keys(await readWalls(page)).length).toBe(before);
    await redo.tap();
    await expect.poll(async () => Object.keys(await readWalls(page)).length).toBe(before - 1);
    await undo.tap();
    await expect.poll(async () => Object.keys(await readWalls(page)).length).toBe(before);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`screenshots in the ${colorScheme} theme`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme });
      await openSynthetic(page, 'small');
      const shot = (name: string) =>
        page.screenshot({ path: testInfo.outputPath(`phone-${name}-${colorScheme}.png`) });
      await shot('nothing-selected');
      await selectAWall(page);
      await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
      await shot('wall-selected');
      await page.keyboard.press('Escape');
      await longPress(page, groupButton(page, 'Rum'));
      await expect(page.getByRole('menu')).toBeVisible();
      await shot('group-menu');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
      await groupButton(page, 'Mer').tap();
      await expect(page.getByRole('menu')).toBeVisible();
      await shot('more-menu');
    });
  }
});

test.describe('in a narrow window with a mouse', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a click on a group button whose menu is open closes the menu', async ({ page }) => {
    await openSynthetic(page, 'small');
    const openings = groupButton(page, 'Öppningar');
    await openings.click();
    expect((await readEditor(page)).tool).toBe('door');
    // The open menu hides the rest of the page from the pointer and from roles, so click by position.
    const box = (await openings.boundingBox())!;
    await openings.click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(200);
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect((await readEditor(page)).tool).toBe('door');
  });
});

test('on a desktop, the tools stay above the canvas and undo, redo and fit float at its bottom left', async ({
  page,
}) => {
  await openSynthetic(page, 'small');
  const canvas = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
  const bar = (await toolbar(page).boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(canvas.y + 1);
  for (const name of ['Markera', 'Vägg', 'Dörr', 'Rita rum', 'Elenhet', 'Bakgrund', 'Foton']) {
    await expect(toolbar(page).getByRole('button', { name, exact: true })).toBeVisible();
  }
  for (const name of ['Ångra', 'Gör om', 'Visa hela planen']) {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
    expect(box.x).toBeLessThan(canvas.x + 200);
    expect(box.y).toBeGreaterThan(canvas.y + canvas.height - 60);
  }
  await toolbar(page).getByRole('button', { name: 'Mer', exact: true }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toContainText([
    'Ta bort markerade',
    'Tolka planritning med AI',
  ]);
  await expect(page.getByRole('menu').getByRole('menuitemradio')).toHaveCount(0);
});
