import { expect, test } from '@playwright/test';
import { readSelection } from './app-modules';
import { openSynthetic, selectTool } from './editor';
import { expectStableViewport } from './layout';
import { placeOnWall, propsOf } from './power';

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
