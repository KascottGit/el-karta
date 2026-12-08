import { expect, test } from '@playwright/test';
import { readSelection } from './app-modules';
import { openSynthetic, runAction, switchFloor } from './editor';
import { expectStableViewport } from './layout';

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the Centraler tree lists the panels and opens the floor of the one tapped', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    await switchFloor(page, 'Plan 1');
    await expectStableViewport(page, async (check) => {
      await runAction(page, 'Centraler');
      const tree = page.getByRole('region', { name: 'Centraler', exact: true });
      await expect(tree).toBeVisible();
      await check('tree open');

      const rows = tree.getByRole('button').filter({ hasNotText: /^Stäng$/ });
      await expect(rows.filter({ hasText: /^C/ }).first()).toBeVisible();
      for (const label of ['UC1', 'UC2', 'UC3', 'UC4']) {
        const row = tree.getByRole('button', { name: new RegExp(`^${label}\\b`) });
        await expect(row).toContainText('Matas från C-F');
        await expect(row).toContainText('säkring');
        expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
      await expect(tree.getByRole('region', { name: 'Utan matning' })).toHaveCount(0);

      const top = page.getByTestId('editor-top-bar');
      const row = tree.getByRole('button', { name: /^UC3\b/ });
      const floor = (await row.textContent())?.match(/(Plan \d+)/)?.[1];
      expect(floor).toBeTruthy();
      await expect(top).not.toContainText(`${floor}`);
      await row.tap();
      await expect(top).toContainText(`${floor}`);
      await expect.poll(async () => (await readSelection(page)).length).toBe(1);
      expect((await readSelection(page))[0]?.collection).toBe('devices');
      await expect(tree).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Säkringar', exact: true })).toBeVisible();
      await check('jumped');
    });
  });
});
