import { expect, test, type Page } from '@playwright/test';
import { openSynthetic, selectTool } from './editor';
import { expectStableViewport } from './layout';
import { placeOnWall, readFloor, type PowerDevice } from './power';

interface Slotted extends PowerDevice {
  placement: PowerDevice['placement'] & { parentId?: string; slot?: number };
}

const breakersIn = async (page: Page, panelId: string) =>
  Object.values((await readFloor(page)).devices as Record<string, Slotted>)
    .filter((d) => d.type === 'breaker' && d.placement.parentId === panelId)
    .sort((a, b) => (a.placement.slot ?? 0) - (b.placement.slot ?? 0));

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('add three breakers, set one to 16 A L2 "Kök uttag", move it to F1, then delete with a question', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    await selectTool(page, 'Elenhet');
    await page
      .getByRole('region', { name: 'Ny elenhet' })
      .getByLabel('Typ')
      .selectOption({ label: 'Huvudcentral' });

    await expectStableViewport(page, async (check) => {
      const panel = await placeOnWall(page);
      const list = page.getByRole('region', { name: 'Säkringar', exact: true });
      await expect(list.getByRole('listitem')).toHaveCount(12);
      await expect(list.getByText('F1 · Ledig')).toBeVisible();

      const add = list.getByRole('button', { name: 'Säkring', exact: true });
      for (let i = 0; i < 3; i++) await add.tap();
      await expect.poll(async () => (await breakersIn(page, panel.id)).length).toBe(3);
      const before = await breakersIn(page, panel.id);
      expect(before.map((b) => b.placement.slot)).toEqual([0, 1, 2]);
      await expect(list.getByText('F4 · Ledig')).toBeVisible();
      await check('breakers added');

      await list.getByRole('button', { name: /^F3/ }).tap();
      const breaker = page
        .getByRole('region')
        .filter({ has: page.getByLabel('Plats') })
        .last();
      await breaker.getByLabel('Märkström').selectOption({ label: '16 A' });
      await breaker.getByLabel('Fas', { exact: true }).selectOption({ label: 'L2' });
      const circuit = breaker.getByLabel('Krets');
      await circuit.fill('Kök uttag');
      await circuit.press('Enter');
      const third = before[2];
      if (!third) throw new Error('no third breaker');
      await expect
        .poll(async () => (await readFloor(page)).devices[third.id]?.props)
        .toEqual({ rating: 16, phase: 'L2', circuit: 'Kök uttag' });
      await expect(breaker.getByLabel('Fas', { exact: true })).toBeVisible();
      await breaker.getByLabel('Poler').selectOption({ label: '3-polig' });
      await expect(breaker.getByLabel('Fas', { exact: true })).toHaveCount(0);
      await breaker.getByLabel('Poler').selectOption({ label: 'Okänt' });
      await breaker.getByLabel('Fas', { exact: true }).selectOption({ label: 'L2' });
      await check('breaker props');

      await breaker.getByLabel('Plats').selectOption({ index: 0 });
      await expect
        .poll(async () => (await breakersIn(page, panel.id)).map((b) => b.id))
        .toEqual([third.id, before[1]?.id, before[0]?.id]);
      await check('moved to F1');

      await breaker.getByRole('button', { name: 'Tillbaka till centralen' }).tap();
      await expect(
        list.getByRole('button', { name: 'F1 · 16 A · L2 · Kök uttag · 0 enheter' }),
      ).toBeVisible();

      await page.getByRole('button', { name: 'Numrera om' }).tap();
      await expect
        .poll(async () => (await breakersIn(page, panel.id)).map((b) => b.label))
        .toEqual(['-F1', '-F2', '-F3']);

      await list.getByRole('button', { name: /^F2/ }).tap();
      await breaker.getByRole('button', { name: 'Ta bort säkringen' }).tap();
      await breaker.getByRole('button', { name: 'Avbryt' }).tap();
      expect(await breakersIn(page, panel.id)).toHaveLength(3);
      await breaker.getByRole('button', { name: 'Ta bort säkringen' }).tap();
      await breaker.getByRole('button', { name: 'Ta bort', exact: true }).tap();
      await expect.poll(async () => (await breakersIn(page, panel.id)).length).toBe(2);
      await check('breaker deleted');

      const header = page.getByRole('region', { name: 'Huvudcentral', exact: true });
      await header.getByRole('button', { name: 'Ta bort enheten' }).tap();
      await expect(page.getByRole('alertdialog')).toContainText('2 säkringar');
      await header.getByRole('button', { name: 'Avbryt' }).tap();
      expect((await readFloor(page)).devices[panel.id]).toBeDefined();
      await header.getByRole('button', { name: 'Ta bort enheten' }).tap();
      await header.getByRole('button', { name: 'Ta bort', exact: true }).tap();
      await expect.poll(async () => (await readFloor(page)).devices[panel.id]).toBeUndefined();
      expect(await breakersIn(page, panel.id)).toHaveLength(0);

      await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
      await expect.poll(async () => (await breakersIn(page, panel.id)).length).toBe(2);
      expect((await readFloor(page)).devices[panel.id]).toBeDefined();
      await check('panel delete undone');
    });
  });
});
