import { expect, test } from '@playwright/test';
import { readOpenFloor, readSelection, worldToPage } from './app-modules';
import { deviceAt, type Device, type Wall } from './devices-fixtures';
import { openSynthetic, selectTool } from './editor';

interface Floor {
  walls: Record<string, Wall>;
  devices: Record<string, Device>;
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a new outlet has no group, and the panel says so', async ({ page }) => {
    await openSynthetic(page, 'small');
    const before = await readOpenFloor<Floor>(page, ['walls', 'devices']);
    const marks = Object.values(before.devices).flatMap((d) => deviceAt(before.walls, d) ?? []);
    const toPage = await worldToPage(page);

    await selectTool(page, 'Elenhet');
    // Tap the middle of each wall that has no device near it until an outlet is placed.
    let outlet: Device | undefined;
    for (const wall of Object.values(before.walls)) {
      const mid = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 };
      if (marks.some((m) => Math.hypot(m.x - mid.x, m.y - mid.y) < 0.6)) continue;
      const at = toPage(mid);
      await page.touchscreen.tap(at.x, at.y);
      const now = (await readOpenFloor<Floor>(page, ['devices'])).devices;
      outlet = Object.values(now).find((d) => !(d.id in before.devices));
      if (outlet) break;
    }
    expect(outlet).toMatchObject({ domain: 'power', type: 'outlet' });
    expect(await readSelection(page)).toEqual([{ collection: 'devices', id: outlet!.id }]);

    const issues = page
      .getByRole('region', { name: 'Enhet', exact: true })
      .getByRole('list', { name: 'Att kontrollera' });
    await expect(issues).toContainText('1 enhet saknar säkring eller grupp.');
    await issues.scrollIntoViewIfNeeded();
    await expect(issues).toBeInViewport();
  });
});
