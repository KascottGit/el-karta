import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, readSelection, worldToPage } from './app-modules';
import { openSynthetic, switchFloor } from './editor';
import { expectStableViewport } from './layout';

const SCALE = 50;
/** A wall far from the synthetic building, 6 m long, on both floors, with three outlets on the first. */
const WALL = { a: { x: 300, y: 300 }, b: { x: 306, y: 300 } };
const OUTLET_OFFSETS = [1, 2, 3];

interface Outlet {
  floor: string;
  wallId: string;
  offset: number;
}

async function setup(page: Page) {
  await openSynthetic(page, 'medium');
  const found = await page.evaluate(
    async ([modelUrl, editorUrl, wall, offsets]) => {
      type Rec = Record<string, Record<string, unknown>>;
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: { floors: Record<string, { name: string }> };
            apply(edit: (draft: { floors: Record<string, { data: Rec }> }) => void): void;
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const first = editorStore.getState().floorId;
      const ids: string[] = [];
      modelStore.getState().apply((draft) => {
        const other = Object.keys(draft.floors).find((id) => id !== first)!;
        for (const floorId of [first, other]) {
          const floor = draft.floors[floorId]!;
          floor.data['walls']![`wall-${floorId}`] = {
            id: `wall-${floorId}`,
            a: wall.a,
            b: wall.b,
            thickness: 0.2,
            provenance: { status: 'manual' },
          };
          if (floorId !== first) continue;
          for (const offset of offsets) {
            const id = crypto.randomUUID();
            ids.push(id);
            floor.data['devices']![id] = {
              id,
              domain: 'power',
              type: 'outlet',
              label: `U${offset}`,
              placement: {
                kind: 'wall',
                wallId: `wall-${floorId}`,
                offset,
                side: 'right',
                height: 0.3,
              },
              props: {},
              ports: [{ id: crypto.randomUUID(), domain: 'power', kind: 'power-in' }],
              provenance: { status: 'manual' },
            };
          }
        }
      });
      const names = Object.fromEntries(
        Object.entries(modelStore.getState().model.floors).map(([id, f]) => [id, f.name]),
      );
      return {
        ids,
        first: names[first]!,
        other: names[Object.keys(names).find((id) => id !== first)!]!,
      };
    },
    [MODEL_STORE, EDITOR_STORE, WALL, OUTLET_OFFSETS] as const,
  );
  await centreView(page);
  return found;
}

/** Puts the wall in the middle of the canvas, so taps near it need no panning. */
async function centreView(page: Page) {
  await page.evaluate(
    async ([editorUrl, wall, scale]) => {
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: {
          getState(): {
            size: { width: number; height: number };
            setViewport(v: { x: number; y: number; scale: number }): void;
          };
        };
      };
      const editor = editorStore.getState();
      editor.setViewport({
        x: editor.size.width / 2 - ((wall.a.x + wall.b.x) / 2) * scale,
        y: editor.size.height * 0.3 - wall.a.y * scale,
        scale,
      });
    },
    [EDITOR_STORE, WALL, SCALE] as const,
  );
}

const select = (page: Page, ids: string[]) =>
  page.evaluate(
    async ([url, items]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: {
          getState(): { select(items: { collection: string; id: string }[]): void };
        };
      };
      editorStore.getState().select(items.map((id) => ({ collection: 'devices', id })));
    },
    [EDITOR_STORE, ids] as const,
  );

const outlets = (page: Page) =>
  page.evaluate(async (url) => {
    const { modelStore } = (await import(/* @vite-ignore */ url)) as {
      modelStore: {
        getState(): {
          model: {
            floors: Record<
              string,
              {
                name: string;
                data: {
                  devices: Record<string, { type: string; placement: Record<string, unknown> }>;
                };
              }
            >;
          };
        };
      };
    };
    const found: Outlet[] = [];
    for (const floor of Object.values(modelStore.getState().model.floors)) {
      for (const d of Object.values(floor.data.devices)) {
        const { placement } = d;
        if (d.type === 'outlet' && String(placement['wallId']).startsWith('wall-')) {
          found.push({
            floor: floor.name,
            wallId: String(placement['wallId']),
            offset: Number(placement['offset']),
          });
        }
      }
    }
    return found.sort((a, b) => a.floor.localeCompare(b.floor) || a.offset - b.offset);
  }, MODEL_STORE);

const offsetsOn = async (page: Page, floor: string) =>
  (await outlets(page)).filter((o) => o.floor === floor).map((o) => o.offset);

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('three outlets are copied, pasted on another floor with a tap, and selected', async ({
    page,
  }) => {
    const { ids, first, other } = await setup(page);
    await select(page, ids);
    await expectStableViewport(page, async (check) => {
      const more = page
        .getByRole('toolbar', { name: 'Verktyg' })
        .getByRole('button', { name: 'Mer', exact: true });
      await more.tap();
      await page.getByRole('menuitem', { name: 'Kopiera', exact: true }).tap();
      await switchFloor(page, other);
      await centreView(page);
      expect(await readSelection(page)).toEqual([]);

      await more.tap();
      await page.getByRole('menuitem', { name: 'Klistra in', exact: true }).tap();
      await check('paste tool active');

      const at = (await worldToPage(page))({ x: 303, y: 300.15 });
      await page.touchscreen.tap(at.x, at.y);
      await expect.poll(async () => (await readSelection(page)).length).toBe(3);
      expect(await offsetsOn(page, other)).toEqual([2, 3, 4]);
      expect(await offsetsOn(page, first)).toEqual(OUTLET_OFFSETS);
      await check('pasted');
    });

    // The tool ended after one paste, and one undo takes the whole paste away.
    await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
    await expect.poll(async () => (await offsetsOn(page, other)).length).toBe(0);
  });
});

test.describe('with a mouse', () => {
  test('Ctrl + C then Ctrl + V pastes at the pointer, but not while a text field has focus', async ({
    page,
  }) => {
    const { ids, first } = await setup(page);
    await select(page, ids);
    await page.keyboard.press('Control+c');

    const toPage = await worldToPage(page);
    const at = toPage({ x: 304.5, y: 299.85 });
    await page.mouse.move(at.x, at.y);
    await page.keyboard.press('Control+v');
    await expect.poll(async () => (await offsetsOn(page, first)).length).toBe(6);
    expect(await offsetsOn(page, first)).toEqual([1, 2, 3, 3.5, 4.5, 5.5]);
    expect(await readSelection(page)).toHaveLength(3);

    // Typing in a field: the shortcuts leave the clipboard and the model alone.
    const field = page.getByRole('textbox').first();
    await field.focus();
    await page.keyboard.press('Control+v');
    await page.keyboard.press('Control+c');
    expect(await offsetsOn(page, first)).toHaveLength(6);
  });
});
