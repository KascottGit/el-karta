import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { EDITOR_STORE, MODEL_STORE } from './app-modules';
import { openSynthetic, runAction } from './editor';
import { expectStableViewport } from './layout';

const OPEN_CHILD = '/src/features/containers/open-child-store.ts';
const LINKED_STORE = '/src/features/linked/linked-store.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/**
 * Opens the Centraler tree, taps a panel and returns its "Säkringar" section. The medium
 * project's main panel only holds the feeders (3-pole), so the phase tests use UC1.
 */
async function openPanel(page: Page, name: RegExp) {
  await runAction(page, 'Centraler');
  const tree = page.getByRole('region', { name: 'Centraler', exact: true });
  await tree.getByRole('button', { name }).first().tap();
  const list = page.getByRole('region', { name: 'Säkringar', exact: true });
  await expect(list).toBeVisible();
  return list;
}

const openList = async (page: Page, name = /^UC1\b/) => {
  await openSynthetic(page, 'medium');
  const list = await openPanel(page, name);
  await list.getByRole('button', { name: 'Gruppförteckning' }).tap();
  const sheet = page.getByTestId('circuit-list-sheet');
  await expect(sheet).toBeVisible();
  return sheet;
};

const openBreaker = (page: Page) =>
  page.evaluate(async (url) => {
    const { openChildStore } = (await import(/* @vite-ignore */ url)) as {
      openChildStore: { getState(): { open: { childId: string } | null } };
    };
    return openChildStore.getState().open?.childId ?? null;
  }, OPEN_CHILD);

const selection = (page: Page) =>
  page.evaluate(async (url) => {
    const { editorStore } = (await import(/* @vite-ignore */ url)) as {
      editorStore: { getState(): { selection: { id: string }[] } };
    };
    return editorStore.getState().selection.map((i) => i.id);
  }, EDITOR_STORE);

test('the circuit list filters on phase and a tap on a row opens that breaker on the plan', async ({
  page,
}) => {
  await openSynthetic(page, 'medium');
  await expectStableViewport(page, async (check) => {
    const list = await openPanel(page, /^UC1\b/);
    await list.getByRole('button', { name: 'Gruppförteckning' }).tap();
    const sheet = page.getByTestId('circuit-list-sheet');
    await expect(sheet).toBeVisible();
    await check('list open');

    const rows = sheet.getByRole('row');
    await expect(sheet.getByRole('columnheader', { name: 'Beteckning' })).toBeVisible();
    const before = await rows.count();
    await expect(sheet.getByText('Ledig').first()).toBeVisible();

    await sheet.getByLabel('Fas', { exact: true }).selectOption('L2');
    await expect.poll(() => rows.count()).toBeLessThan(before);
    const filtered = await rows.count();
    expect(filtered).toBeGreaterThan(1);
    const cells = await rows.nth(1).getByRole('cell').allTextContents();
    expect(cells[2]).toBe('L2');

    const designation = cells[0]!;
    await rows.nth(1).getByRole('button').tap();
    await expect(sheet).toHaveCount(0);
    await expect.poll(() => openBreaker(page)).not.toBeNull();
    expect((await selection(page)).length).toBe(1);
    await expect(page.getByRole('region', { name: 'Säkringar', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Beteckning').first()).toHaveValue(designation);
    await check('after jump');
  });
});

test('the focused circuit is marked in the list', async ({ page }) => {
  const sheet = await openList(page);
  await page.evaluate(
    async ([modelUrl, editorUrl, linkedUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<
                string,
                {
                  data: {
                    devices: Record<string, { id: string; placement: { parentId?: string } }>;
                  };
                }
              >;
            };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { selection: { id: string }[] } };
      };
      const { linkedStore } = (await import(/* @vite-ignore */ linkedUrl)) as {
        linkedStore: { setState(s: { focus: string }): void };
      };
      const panelId = editorStore.getState().selection[0]!.id;
      const breaker = Object.values(modelStore.getState().model.floors)
        .flatMap((f) => Object.values(f.data.devices))
        .find((d) => d.placement.parentId === panelId)!;
      linkedStore.setState({ focus: breaker.id });
    },
    [MODEL_STORE, EDITOR_STORE, LINKED_STORE] as const,
  );
  const marked = sheet.locator('tr[data-link="focus"]');
  await expect(marked).toHaveCount(1);
  expect(await marked.first().getAttribute('data-slot')).toBe('0');
});

test('the CSV has the filtered rows, semicolons and a BOM', async ({ page }) => {
  const sheet = await openList(page);
  await sheet.getByLabel('Fas', { exact: true }).selectOption('L2');
  const shown = (await sheet.getByRole('row').count()) - 1;
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Exportera CSV' }).tap();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/-gruppforteckning\.csv$/);
  const text = await readFile((await file.path()), 'utf8');
  expect(text.startsWith('﻿')).toBe(true);
  const lines = text.trimEnd().split('\r\n');
  expect(lines[0]).toBe('﻿Beteckning;Märkström (A);Poler/fas;Typ;Krets;Enheter;Rum;Våningar');
  expect(lines).toHaveLength(shown + 1);
  for (const line of lines.slice(1)) expect(line.split(';')[2]).toBe('L2');
});

test('in print media only the list is shown', async ({ page }) => {
  const sheet = await openList(page);
  await page.emulateMedia({ media: 'print' });
  await expect(sheet.getByRole('table')).toBeVisible();
  await expect(sheet.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(sheet.getByText(/Syntetiskt|·/).first()).toBeVisible();
  await expect(page.getByTestId('editor-top-bar')).toBeHidden();
  await expect(page.getByTestId('floor-editor-canvas')).toBeHidden();
  await expect(sheet.getByRole('button', { name: 'Exportera CSV' })).toBeHidden();
  await expect(sheet.getByLabel('Fas', { exact: true })).toBeHidden();
  const box = await sheet.boundingBox();
  expect(box?.y).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/circuit-list-print.png', fullPage: true });
});
