import { expect, test, type Page } from '@playwright/test';
import { openSynthetic, selectTool } from './editor';
import { fixture } from './background';
import { expectStableViewport } from './layout';
import { placeOnWall, readFloor } from './power';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const breakers = async (page: Page, panelId: string) =>
  Object.values((await readFloor(page)).devices)
    .filter(
      (d) => d.type === 'breaker' && (d.placement as { parentId?: string }).parentId === panelId,
    )
    .sort(
      (a, b) =>
        ((a.placement as { slot?: number }).slot ?? 0) -
        ((b.placement as { slot?: number }).slot ?? 0),
    );

test('a gruppförteckning from Excel becomes the breakers of a new main panel', async ({ page }) => {
  await openSynthetic(page, 'small');
  await selectTool(page, 'Elenhet');
  await page
    .getByRole('region', { name: 'Ny elenhet' })
    .getByLabel('Typ')
    .selectOption({ label: 'Huvudcentral' });

  await expectStableViewport(page, async (check) => {
    const panel = await placeOnWall(page);
    const list = page.getByRole('region', { name: 'Säkringar', exact: true });
    await expect(list.getByText('F1 · Ledig')).toBeVisible();
    await list.getByRole('button', { name: 'Importera' }).tap();
    const sheet = page.getByTestId('circuit-import-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Importera' })).toBeDisabled();
    await check('import sheet open');

    await sheet.getByLabel('Fil (CSV)').setInputFiles(fixture('gruppforteckning-excel.csv'));
    await expect(sheet.getByLabel('Rader för central')).toHaveValue('A1');
    await expect(sheet.getByText('16 rader importeras')).toBeVisible();
    const preview = sheet.getByRole('table', { name: 'Rader som importeras' });
    await expect(preview.getByRole('row')).toHaveCount(17);
    await expect(preview.getByText('Varning')).toHaveCount(1);
    await expect(preview.getByText(/Märkström \(A\): ”15” kan inte tolkas/)).toBeVisible();
    await check('preview');

    await sheet.getByLabel('Rader för central').selectOption('U1');
    await expect(sheet.getByText('2 rader importeras')).toBeVisible();
    await sheet.getByLabel('Rader för central').selectOption('A1');

    await sheet.getByRole('button', { name: 'Importera' }).tap();
    await expect(sheet).toHaveCount(0);
    await expect.poll(async () => (await breakers(page, panel.id)).length).toBe(16);
    const stored = await breakers(page, panel.id);
    expect(stored[0]).toMatchObject({
      label: '1',
      props: { rating: 10, phase: 'L1', kind: 'MCB', circuit: 'Belysning kök, hall' },
      provenance: { status: 'manual', source: 'csv' },
    });
    expect(stored[4]?.props).toEqual({ rating: 16, poles: 3, circuit: 'Spis' });
    expect(stored[13]?.props).toEqual({ phase: 'L3', circuit: 'Utebelysning; garage' });

    await expect(list.getByRole('listitem')).toHaveCount(16);
    await expect(
      list.getByRole('button', { name: /^F1 · 10 A · L1 · Belysning kök, hall/ }),
    ).toBeVisible();
    await expect(list.getByRole('button', { name: /^F5 · 16 A · 3-polig · Spis/ })).toBeVisible();
    await check('imported');
  });
});
