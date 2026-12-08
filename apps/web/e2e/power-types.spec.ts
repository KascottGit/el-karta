import { expect, test, type Page } from '@playwright/test';
import { readOpenFloor, readSelection, worldToPage } from './app-modules';
import { deviceAt, type Device, type Wall } from './devices-fixtures';
import { openSynthetic, selectTool } from './editor';
import { expectStableViewport } from './layout';

type PowerDevice = Device & { props: Record<string, unknown> };
interface Floor {
  walls: Record<string, Wall>;
  devices: Record<string, PowerDevice>;
}

const readFloor = (page: Page) => readOpenFloor<Floor>(page, ['walls', 'devices']);
const propsOf = async (page: Page, id: string) => (await readFloor(page)).devices[id]?.props;

/** Taps along the walls, clear of every device, until a device of a new id appears. */
async function placeOnWall(page: Page): Promise<PowerDevice> {
  const before = await readFloor(page);
  const marks = Object.values(before.devices).flatMap((d) => deviceAt(before.walls, d) ?? []);
  const toPage = await worldToPage(page);
  for (const wall of Object.values(before.walls)) {
    for (const t of [0.5, 0.3, 0.7]) {
      const at = {
        x: wall.a.x + (wall.b.x - wall.a.x) * t,
        y: wall.a.y + (wall.b.y - wall.a.y) * t,
      };
      if (marks.some((m) => Math.hypot(m.x - at.x, m.y - at.y) < 0.6)) continue;
      const p = toPage(at);
      await page.touchscreen.tap(p.x, p.y);
      const added = Object.values((await readFloor(page)).devices).find(
        (d) => !(d.id in before.devices),
      );
      if (added) return added;
    }
  }
  throw new Error('no wall to place on');
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('place a panel, a 3-phase outlet and an emergency light and fill in their props', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    await selectTool(page, 'Elenhet');
    const type = page.getByRole('region', { name: 'Ny elenhet' }).getByLabel('Typ');
    await expect(type.locator('optgroup')).toHaveCount(5);
    await expect(type.locator('option[value="breaker"]')).toHaveCount(0);

    await expectStableViewport(page, async (check) => {
      await type.selectOption({ label: 'Huvudcentral' });
      const placed = await placeOnWall(page);
      expect(placed).toMatchObject({ type: 'main_panel', placement: { height: 1.4 } });
      expect(await readSelection(page)).toEqual([{ collection: 'devices', id: placed.id }]);
      await check('panel placed');

      const panel = page.getByRole('region', { name: 'Huvudcentral', exact: true });
      await expect(panel.getByLabel('Typ').locator('option')).toHaveText([
        'Huvudcentral',
        'Undercentral',
      ]);
      const slots = panel.getByLabel('Antal platser');
      await slots.fill('24');
      await slots.press('Enter');
      const fuse = panel.getByLabel('Huvudsäkring');
      await fuse.fill('63');
      await fuse.press('Enter');
      await panel.getByLabel('Faser').selectOption({ label: '3 faser' });
      await expect
        .poll(() => propsOf(page, placed.id))
        .toEqual({
          slots: 24,
          mainFuse: 63,
          phases: 3,
        });
      await panel.getByLabel('Faser').selectOption({ label: 'Okänt' });
      await expect.poll(() => propsOf(page, placed.id)).toEqual({ slots: 24, mainFuse: 63 });
      await check('panel props');

      await selectTool(page, 'Elenhet');
      await type.selectOption({ label: 'Trefasuttag' });
      const outlet = await placeOnWall(page);
      expect(outlet).toMatchObject({ type: 'outlet_3phase', placement: { height: 0.4 } });
      const outletPanel = page.getByRole('region', { name: 'Trefasuttag', exact: true });
      await outletPanel.getByLabel('Märkström').selectOption({ label: '32 A' });
      await expect.poll(() => propsOf(page, outlet.id)).toEqual({ rating: 32 });
      await expect(outletPanel.getByLabel('Typ').locator('option')).toHaveText([
        'Vägguttag',
        'Trefasuttag',
      ]);

      await selectTool(page, 'Elenhet');
      await type.selectOption({ label: 'Nödbelysning' });
      const light = await placeOnWall(page);
      expect(light).toMatchObject({ type: 'emergency_light', placement: { height: 2.2 } });
      await check('emergency light placed');
    });
  });
});
