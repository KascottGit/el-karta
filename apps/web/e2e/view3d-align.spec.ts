import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE } from './app-modules';
import { selectTool } from './editor';
import { view3dBox } from './view3d';

/** The open floor and the others of its building, bottom first. */
const readStack = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl]) => {
      type Floor = {
        id: string;
        buildingId: string;
        sortOrder: number;
        data: { elevation: number };
      };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: { getState(): { model: { floors: Record<string, Floor> } } };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const { floors } = modelStore.getState().model;
      const open = editorStore.getState().floorId;
      const stack = Object.values(floors)
        .filter((f) => f.buildingId === floors[open]!.buildingId)
        .sort((a, b) => a.data.elevation - b.data.elevation || a.sortOrder - b.sortOrder)
        .map((f) => f.id);
      return { open, stack };
    },
    [MODEL_STORE, EDITOR_STORE] as const,
  );

const drawnFloors = (page: Page) => page.evaluate(() => window.__view3d?.drawnFloors() ?? {});

const panel = (page: Page) => page.getByRole('region', { name: 'Linjera våning' });

async function checkAlignShowsBothFloors(page: Page) {
  await page.goto('/dev/synthetic/medium?view=split');
  await view3dBox(page);
  const { open, stack } = await readStack(page);
  const at = stack.indexOf(open);
  const reference = stack[at - 1] ?? stack[at + 1]!;
  const other = stack.find((id) => id !== open && id !== reference)!;
  await expect.poll(() => drawnFloors(page)).toEqual({ [open]: null });

  // The align tool overrides the floor menu: this floor and its reference, tinted.
  await selectTool(page, 'Linjera våning');
  await expect.poll(() => drawnFloors(page)).toEqual({ [open]: 'floor', [reference]: 'reference' });

  // Choosing another reference floor shows that one instead.
  await panel(page).getByLabel('Referensvåning').selectOption(other);
  await expect.poll(() => drawnFloors(page)).toEqual({ [open]: 'floor', [other]: 'reference' });

  // Leaving the tool gives the floor menu its choice back, untinted.
  await selectTool(page, 'Markera');
  await expect.poll(() => drawnFloors(page)).toEqual({ [open]: null });
}

test('while aligning, 3D shows this floor and its reference floor, tinted', async ({ page }) => {
  await checkAlignShowsBothFloors(page);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('while aligning, 3D shows this floor and its reference floor, tinted', async ({ page }) => {
    await checkAlignShowsBothFloors(page);
  });
});
