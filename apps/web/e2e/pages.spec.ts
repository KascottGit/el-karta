import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockSupabase } from './mock-supabase';

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const THEMES = [
  { theme: 'light', choice: 'Ljust' },
  { theme: 'dark', choice: 'Mörkt' },
] as const;

const header = (page: Page) => page.getByTestId('app-header');

async function chooseTheme(page: Page, choice: 'Ljust' | 'Mörkt') {
  await header(page).getByRole('button', { name: 'Meny' }).tap();
  await page.getByRole('menuitemradio', { name: choice }).tap();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

/** The page has no horizontal scroll and every listed control is at least 44 px tall. */
async function expectTouchFriendly(page: Page, controls: Locator[]) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for (const control of controls) {
    expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

test.describe('on a phone', () => {
  test.use(phone);

  for (const { theme, choice } of THEMES) {
    test(`creates a project, adds a floor and opens it in five taps or fewer (${theme})`, async ({
      page,
    }, testInfo) => {
      await mockSupabase(page);
      await page.goto('/');
      await chooseTheme(page, choice);
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);

      await expect(page.getByRole('heading', { name: 'Projekt', exact: true })).toBeVisible();
      await expect(page.getByText('Inga projekt ännu.')).toBeVisible();
      const newProject = page.getByRole('button', { name: 'Nytt projekt' });
      await expectTouchFriendly(page, [newProject, header(page).getByRole('button')]);
      await expect(header(page)).toHaveJSProperty('offsetHeight', 48);
      await page.screenshot({ path: testInfo.outputPath(`list-empty-${theme}.png`) });

      let taps = 0;
      const tap = async (target: Locator) => {
        taps += 1;
        await target.tap();
      };

      await tap(newProject);
      await expect(page.getByLabel('Namn')).toBeFocused();
      await page.keyboard.type('Villa Ek');
      await tap(page.getByRole('button', { name: 'Skapa projekt' }));
      await expect(page.getByRole('heading', { name: 'Villa Ek' })).toBeVisible();
      await expect(page.getByRole('link', { name: /Plan 1/ })).toBeVisible();

      await tap(page.getByRole('button', { name: 'Lägg till våning' }));
      const plan2 = page.getByRole('link', { name: /Plan 2/ });
      await expect(plan2).toBeVisible();
      await expectTouchFriendly(page, [
        plan2,
        page.getByRole('button', { name: 'Fler val för Plan 2' }),
        page.getByRole('button', { name: 'Lägg till våning' }),
      ]);
      await page.screenshot({ path: testInfo.outputPath(`project-${theme}.png`) });

      await tap(plan2);
      await expect(page.getByTestId('floor-editor-canvas').locator('canvas').first()).toBeVisible();
      await expect(page.getByTestId('editor-top-bar').getByRole('heading')).toContainText('Plan 2');
      expect(taps).toBeLessThanOrEqual(5);

      await page.getByTestId('editor-top-bar').getByRole('link', { name: 'Till projektet' }).tap();
      await header(page).getByRole('link', { name: 'El-karta' }).tap();
      await expect(page.getByRole('link', { name: /Villa Ek/ })).toBeVisible();
      await expect(page.getByRole('link', { name: /Villa Ek/ })).toContainText('Bostad');
      await page.screenshot({ path: testInfo.outputPath(`list-${theme}.png`) });
    });

    test(`the sign-in page sends a magic link (${theme})`, async ({ page }, testInfo) => {
      await mockSupabase(page, { signedIn: false });
      await page.goto('/');
      await expect(page).toHaveURL(/\/sign-in$/);
      await chooseTheme(page, choice);
      const submit = page.getByRole('button', { name: 'Skicka inloggningslänk' });
      await expectTouchFriendly(page, [submit, page.getByLabel('E-post')]);
      await expect(page.getByText('ska utföras av en behörig elinstallatör')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`sign-in-${theme}.png`) });

      await submit.tap();
      await expect(page.getByText('Ange en giltig e-postadress.')).toBeVisible();
      await page.getByLabel('E-post').fill('ny@example.se');
      await submit.tap();
      await expect(page.getByRole('status')).toContainText('ny@example.se');
      await page.getByRole('button', { name: 'Använd en annan e-postadress' }).tap();
      await expect(page.getByLabel('E-post')).toBeVisible();
    });
  }

  test('the safety note and sign-out are in the menu on the list pages', async ({ page }) => {
    const mock = await mockSupabase(page);
    await page.goto('/');
    await expect(page.locator('footer')).toHaveCount(0);
    await header(page).getByRole('button', { name: 'Meny' }).tap();
    const menu = page.getByRole('menu');
    await expect(menu.getByText(`Inloggad som ${mock.email}`)).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Alla projekt' })).toBeVisible();
    const note = menu.getByText('ska utföras av en behörig elinstallatör');
    await note.scrollIntoViewIfNeeded();
    await expect(note).toBeInViewport();
    await menu.getByRole('menuitem', { name: 'Logga ut' }).tap();
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Skicka inloggningslänk' })).toBeVisible();
    await page.goto('/');
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('an unknown address shows a notice with a way back', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/no/such/page');
    await expect(page.getByRole('heading', { name: 'Sidan finns inte' })).toBeVisible();
    await page.getByRole('link', { name: 'Till startsidan' }).tap();
    await expect(page.getByRole('heading', { name: 'Projekt', exact: true })).toBeVisible();
  });

  test('calls the mock does not know are answered 501, not with made-up data', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/');
    const status = await page.evaluate(async () => {
      const response = await fetch('http://127.0.0.1:54321/rest/v1/rpc/no_such_function', {
        method: 'POST',
      });
      return response.status;
    });
    expect(status).toBe(501);
  });

  test('floors are renamed, reordered and deleted from their row menu, and the project shared', async ({
    page,
  }) => {
    await mockSupabase(page);
    await page.goto('/');
    const newProject = page.getByRole('button', { name: 'Nytt projekt' });
    await newProject.tap();
    await page.getByRole('button', { name: 'Avbryt' }).tap();
    await expect(newProject).toBeFocused();
    await newProject.tap();
    await page.getByLabel('Namn').fill('Kontoret');
    await page.getByLabel('Typ av byggnad').selectOption('office');
    await page.getByRole('button', { name: 'Skapa projekt' }).tap();
    await expect(page.getByRole('heading', { name: 'Kontoret' })).toBeVisible();
    await expect(page.getByText('Kontor', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Lägg till våning' }).tap();
    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(2);
    // Highest floor first.
    await expect(rows.nth(0)).toContainText('Plan 2');
    // The "Öppna" pill is decoration: the link is named by the floor and its summary.
    await expect(page.getByRole('link', { name: 'Plan 2 0 enheter', exact: true })).toBeVisible();

    const rowMenu = async (floor: string, item: string) => {
      await page.getByRole('button', { name: `Fler val för ${floor}` }).tap();
      await page.getByRole('menuitem', { name: item }).tap();
    };

    await rowMenu('Plan 2', 'Flytta ned');
    await expect(rows.nth(0)).toContainText('Plan 1');
    await page.getByRole('button', { name: 'Fler val för Plan 1' }).tap();
    await expect(page.getByRole('menuitem', { name: 'Flytta upp' })).toBeDisabled();
    await page.keyboard.press('Escape');

    await rowMenu('Plan 2', 'Byt namn');
    const name = page.getByLabel('Våningens namn');
    await expect(name).toBeFocused();
    await name.fill('Källare');
    await page.getByRole('button', { name: 'Spara', exact: true }).tap();
    await expect(page.getByRole('link', { name: /Källare/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fler val för Källare' })).toBeFocused();

    await rowMenu('Källare', 'Ta bort');
    const confirm = page.getByRole('alertdialog', { name: 'Ta bort Källare' });
    await expect(confirm.getByRole('button', { name: 'Avbryt' })).toBeFocused();
    await confirm.getByRole('button', { name: 'Avbryt' }).tap();
    await expect(page.getByRole('button', { name: 'Fler val för Källare' })).toBeFocused();
    await rowMenu('Källare', 'Ta bort');
    await confirm.getByRole('button', { name: 'Ta bort' }).tap();
    await expect(rows).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Lägg till våning' })).toBeFocused();
    await page.getByRole('button', { name: 'Fler val för Plan 1' }).tap();
    const deleteItem = page.getByRole('menuitem', { name: 'Ta bort' });
    await expect(deleteItem).toBeDisabled();
    await expect(deleteItem).toHaveAccessibleDescription('Ett projekt måste ha minst en våning.');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Lägg till byggnad' }).tap();
    await expect(page.getByRole('heading', { name: 'Byggnad 2' })).toBeVisible();

    await page.getByRole('button', { name: 'Dela projektet' }).tap();
    await page.getByLabel('E-post till den du vill dela med').fill('kollega@example.se');
    await page.getByRole('button', { name: 'Dela', exact: true }).tap();
    await expect(page.getByRole('status').filter({ hasText: 'Projektet är delat.' })).toBeVisible();
  });
});

test('on a laptop the projects are a grid', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const mock = await mockSupabase(page);
  const kinds = ['home', 'office', 'warehouse', 'other', 'home'] as const;
  kinds.forEach((kind, i) => {
    mock.tables['projects']!.push({
      id: `p${i}`,
      name: `Projekt ${i + 1}`,
      kind,
      updated_at: new Date(Date.now() - i * 1000).toISOString(),
    });
  });
  await page.goto('/');
  const cards = page.getByRole('main').getByRole('link');
  await expect(cards).toHaveCount(5);
  const [first, second] = await Promise.all([
    cards.nth(0).boundingBox(),
    cards.nth(1).boundingBox(),
  ]);
  expect(second!.y).toBe(first!.y);
  await page.screenshot({ path: testInfo.outputPath('list-desktop-light.png') });
});
