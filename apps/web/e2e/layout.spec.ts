import { expect, test, type Locator, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE } from './app-modules';
import { openSynthetic } from './editor';
import { expectStableViewport } from './layout';

/** Dev-only switches for the synthetic page's in-memory saves (`?save=memory`). */
const SYNTHETIC_SAVE = '/src/features/floorplan/dev/synthetic-save.ts';

const TOP_BAR_HEIGHT = 48;

const setSave = (page: Page, state: { hold?: boolean; fail?: boolean }) =>
  page.evaluate(
    async ([url, next]) => {
      const { syntheticSaveStore } = (await import(/* @vite-ignore */ url)) as {
        syntheticSaveStore: { setState(s: { hold?: boolean; fail?: boolean }): void };
      };
      syntheticSaveStore.setState(next);
    },
    [SYNTHETIC_SAVE, state] as const,
  );

interface FloorDoc {
  id: string;
  version: number;
  data: {
    walls: Record<string, { thickness: number }>;
    openings: Record<string, { width: number }>;
  };
}

/** Makes the first wall of the open floor a centimetre thicker, as an edit through the model store. */
const thickenWall = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): { apply(edit: (draft: { floors: Record<string, FloorDoc> }) => void): void };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const floorId = editorStore.getState().floorId;
      modelStore.getState().apply((draft) => {
        Object.values(draft.floors[floorId]!.data.walls)[0]!.thickness += 0.01;
      });
    },
    [MODEL_STORE, EDITOR_STORE] as const,
  );

/**
 * Deletes an opening of the open floor in the stored copy, as another user would, then widens it
 * here: saving that change finds the opening gone and reports a conflict.
 */
const conflictingEdit = (page: Page) =>
  page.evaluate(
    async ([saveUrl, modelUrl, editorUrl]) => {
      interface Remote {
        loadProject(id: string): Promise<{ floors: Record<string, FloorDoc> }>;
        saveFloor(record: FloorDoc, version: number): Promise<unknown>;
      }
      const { syntheticSaveStore } = (await import(/* @vite-ignore */ saveUrl)) as {
        syntheticSaveStore: { getState(): { remote: Remote } };
      };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: { project: { id: string } };
            apply(edit: (draft: { floors: Record<string, FloorDoc> }) => void): void;
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const floorId = editorStore.getState().floorId;
      const remote = syntheticSaveStore.getState().remote;
      const stored = await remote.loadProject(modelStore.getState().model.project.id);
      const floor = stored.floors[floorId]!;
      const openingId = Object.keys(floor.data.openings)[0]!;
      const openings = { ...floor.data.openings };
      delete openings[openingId];
      await remote.saveFloor({ ...floor, data: { ...floor.data, openings } }, floor.version);
      modelStore.getState().apply((draft) => {
        draft.floors[floorId]!.data.openings[openingId]!.width += 0.01;
      });
    },
    [SYNTHETIC_SAVE, MODEL_STORE, EDITOR_STORE] as const,
  );

const topBar = (page: Page) => page.getByTestId('editor-top-bar');
const saveButton = (page: Page, label: string | RegExp) =>
  topBar(page).getByRole('button', { name: label, exact: true });
const toastWith = (page: Page, text: string | RegExp) =>
  page.locator('[data-sonner-toast]').filter({ hasText: text });

async function expectTopBarHeight(page: Page) {
  expect((await topBar(page).boundingBox())?.height).toBe(TOP_BAR_HEIGHT);
}

for (const device of [
  {
    name: 'on a phone',
    use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    views: ['2d', '3d'],
  },
  { name: 'on a laptop', use: { viewport: { width: 1280, height: 800 } }, views: ['split'] },
] as const) {
  test.describe(device.name, () => {
    test.use(device.use);
    const press = (l: Locator) => (device.use.viewport.width < 768 ? l.tap() : l.click());

    for (const view of device.views) {
      test(`the canvas holds still while saving, failing, retrying and with a conflict (${view})`, async ({
        page,
      }) => {
        await page.goto(`/dev/synthetic/small?save=memory&view=${view}`);
        if (view !== '3d') {
          await expect(
            page.getByTestId('floor-editor-canvas').locator('canvas').first(),
          ).toBeVisible();
        }
        if (view !== '2d') await expect(page.getByTestId('view3d-canvas')).toBeVisible();
        await expect(saveButton(page, 'Sparat')).toBeVisible();
        await expectTopBarHeight(page);

        await expectStableViewport(page, async (check) => {
          const step = async (label: string) => {
            await check(label);
            await expectTopBarHeight(page);
          };

          await setSave(page, { hold: true });
          await thickenWall(page);
          await expect(saveButton(page, 'Osparade ändringar')).toBeVisible();
          await step('unsaved');
          await expect(saveButton(page, 'Sparar …')).toBeVisible();
          await step('saving');
          await setSave(page, { hold: false });
          await expect(saveButton(page, 'Sparat')).toBeVisible();
          await expect(page.getByRole('status').filter({ hasText: /^Sparat$/ })).toHaveCount(1);
          await step('saved');

          await setSave(page, { fail: true });
          await thickenWall(page);
          await expect(saveButton(page, 'Inte sparat')).toBeVisible();
          await expect(toastWith(page, 'Inte sparat')).toHaveCount(1);
          await step('failed');
          await press(saveButton(page, 'Inte sparat'));
          const details = page.getByRole('dialog');
          await expect(details.getByText('sparas automatiskt så snart det går')).toBeVisible();
          await step('failed, details open');
          await setSave(page, { fail: false });
          await press(details.getByRole('button', { name: 'Försök igen' }));
          await expect(saveButton(page, 'Sparat')).toBeVisible();
          await expect(toastWith(page, 'Inte sparat')).toHaveCount(0);
          await step('retried');
          await page.keyboard.press('Escape');
          await expect(details).toHaveCount(0);

          await conflictingEdit(page);
          const conflict = '1 ändring kunde inte sparas';
          await expect(saveButton(page, conflict)).toBeVisible({ timeout: 10_000 });
          await expect(toastWith(page, conflict)).toHaveCount(1);
          await step('conflict');
          await press(saveButton(page, conflict));
          await expect(details.getByText('Ändringar som inte kunde sparas')).toBeVisible();
          await step('conflict, details open');
          await press(details.getByRole('button', { name: 'Rensa listan' }));
          await expect(saveButton(page, 'Sparat')).toBeVisible();
          await step('conflicts cleared');
        });
      });
    }

    test('the theme is chosen in the editor menu and kept after a reload', async ({ page }) => {
      await openSynthetic(page, 'small');
      const html = page.locator('html');
      const choose = async (name: string) => {
        await press(topBar(page).getByRole('button', { name: 'Meny' }));
        await press(page.getByRole('menuitemradio', { name }));
        await expect(page.getByRole('menu')).toHaveCount(0);
      };

      await choose('Mörkt');
      await expect(html).toHaveClass(/\bdark\b/);
      await page.reload();
      await expect(page.getByTestId('floor-editor-canvas')).toBeVisible();
      await expect(html).toHaveClass(/\bdark\b/);
      await press(topBar(page).getByRole('button', { name: 'Meny' }));
      await expect(page.getByRole('menuitemradio', { name: 'Mörkt' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await page.keyboard.press('Escape');

      await choose('Ljust');
      await expect(html).not.toHaveClass(/\bdark\b/);
      await page.reload();
      await expect(page.getByTestId('floor-editor-canvas')).toBeVisible();
      await expect(html).not.toHaveClass(/\bdark\b/);
    });

    test('a floor that is not there still shows the top bar, its menu and a way back', async ({
      page,
    }) => {
      await page.goto('/dev/synthetic/small?floor=no-such-floor');
      await expect(page.getByText('Våningen finns inte i projektet.')).toBeVisible();
      await expectTopBarHeight(page);
      await press(topBar(page).getByRole('button', { name: 'Meny' }));
      await expect(page.getByRole('menuitemradio', { name: 'Mörkt' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
      await press(topBar(page).getByRole('link', { name: 'Till projektet' }));
      await expect(page).not.toHaveURL(/dev\/synthetic/);
    });

    test('the editor has its own top bar; the safety note is in its menu', async ({ page }) => {
      await openSynthetic(page, 'small');
      await expectTopBarHeight(page);
      await expect(page.locator('footer')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'El-karta' })).toHaveCount(0);
      // Toasts keep clear of the home indicator in the editor.
      expect(
        await page.evaluate(() =>
          document.documentElement.style.getPropertyValue('--toast-offset'),
        ),
      ).toContain('safe-area-inset-bottom');

      await press(topBar(page).getByRole('button', { name: 'Meny' }));
      const menu = page.getByRole('menu');
      await expect(menu.getByRole('menuitemradio', { name: 'Mörkt' })).toBeVisible();
      // Without a session (the synthetic route) there is no project list to go to.
      await expect(menu.getByRole('menuitem', { name: 'Alla projekt' })).toHaveCount(0);
      const note = menu.getByText('ska utföras av en behörig elinstallatör');
      await note.scrollIntoViewIfNeeded();
      await expect(note).toBeInViewport();
    });
  });
}
