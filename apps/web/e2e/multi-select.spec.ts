import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, readSelection, worldToPage, type Pt } from './app-modules';
import { openSynthetic } from './editor';
import { fingerDrag, fingerHold } from './input';
import { expectStableViewport } from './layout';

const BOX_STORE = '/src/features/floorplan/canvas/box-select-store.ts';
const SCALE = 60;
/** A spot far from the synthetic building, so nothing else is drawn near the test devices. */
const ORIGIN = { x: 200, y: 200 };

interface Scene {
  lights: string[];
  outlets: string[];
  toPage: (world: Pt) => Pt;
}

/**
 * Adds three ceiling lights in a row at `ORIGIN` and five outlets a metre and a half below them,
 * then points the view there at 60 px/m, with `ORIGIN` at `at` (fractions of the canvas).
 */
async function scene(page: Page, at: Pt): Promise<Scene> {
  await openSynthetic(page, 'small');
  const ids = await page.evaluate(
    async ([modelUrl, editorUrl, origin, scale, at]) => {
      type Device = Record<string, unknown>;
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            apply(
              edit: (draft: {
                floors: Record<string, { data: { devices: Record<string, Device> } }>;
              }) => void,
            ): void;
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: {
          getState(): {
            floorId: string;
            size: { width: number; height: number };
            setViewport(v: { x: number; y: number; scale: number }): void;
          };
        };
      };
      const device = (type: string, x: number, y: number): Device => ({
        id: crypto.randomUUID(),
        domain: 'power',
        type,
        label: '',
        placement: { kind: 'floor', at: { x, y } },
        props: {},
        ports: [],
        provenance: { status: 'manual' },
      });
      const lights = [-1.5, 0, 1.5].map((dx) => device('ceiling_light', origin.x + dx, origin.y));
      const outlets = [-2, -1, 0, 1, 2].map((dx) =>
        device('outlet', origin.x + dx, origin.y + 1.5),
      );
      const editor = editorStore.getState();
      modelStore.getState().apply((draft) => {
        const devices = draft.floors[editor.floorId]!.data.devices;
        for (const d of [...lights, ...outlets]) devices[d.id as string] = d;
      });
      const { width, height } = editor.size;
      editor.setViewport({
        x: width * at.x - origin.x * scale,
        y: height * at.y - origin.y * scale,
        scale,
      });
      return {
        lights: lights.map((d) => d.id as string),
        outlets: outlets.map((d) => d.id as string),
      };
    },
    [MODEL_STORE, EDITOR_STORE, ORIGIN, SCALE, at] as const,
  );
  const toPage = await worldToPage(page);
  return { ...ids, toPage: (p) => toPage({ x: ORIGIN.x + p.x, y: ORIGIN.y + p.y }) };
}

const devices = (...ids: string[]) => ids.map((id) => ({ collection: 'devices', id }));

const readBox = (page: Page) =>
  page.evaluate(async (url) => {
    const { boxSelectStore } = (await import(/* @vite-ignore */ url)) as {
      boxSelectStore: { getState(): { box: unknown } };
    };
    return boxSelectStore.getState().box;
  }, BOX_STORE);

test('a mouse drag draws a box that selects the devices in it, and Shift + drag adds', async ({
  page,
}) => {
  const { lights, toPage } = await scene(page, { x: 0.4, y: 0.4 });
  const [a, b, c] = lights as [string, string, string];

  const from = toPage({ x: -2.2, y: -0.5 });
  const to = toPage({ x: 0.7, y: 0.5 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  expect(await readBox(page)).not.toBeNull();
  await page.mouse.up();
  expect(await readBox(page)).toBeNull();
  expect(await readSelection(page)).toEqual(devices(a, b));

  const more = toPage({ x: 1, y: -0.5 });
  const end = toPage({ x: 2, y: 0.5 });
  await page.keyboard.down('Shift');
  await page.mouse.move(more.x, more.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await readSelection(page)).toEqual(devices(a, b, c));
  await expect(page.getByRole('region', { name: '3 markerade', exact: true })).toBeVisible();

  // Without Shift a new box replaces the selection; an empty one clears it.
  await page.mouse.move(more.x, more.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  expect(await readSelection(page)).toEqual(devices(c));
  const empty = toPage({ x: -3, y: 3 });
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.down();
  await page.mouse.move(empty.x + 40, empty.y + 40, { steps: 4 });
  await page.mouse.up();
  expect(await readSelection(page)).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a long press adds lights to the selection, and a long press on empty canvas drags a box', async ({
    page,
  }) => {
    const { lights, outlets, toPage } = await scene(page, { x: 0.5, y: 0.25 });
    const [a, b, c] = lights as [string, string, string];
    const cdp = await page.context().newCDPSession(page);

    await expectStableViewport(page, async (check) => {
      const third = toPage({ x: 1.5, y: 0 });
      await page.touchscreen.tap(third.x, third.y);
      expect(await readSelection(page)).toEqual(devices(c));
      await check('one light selected');

      await fingerHold(cdp, toPage({ x: -1.5, y: 0 }));
      await fingerHold(cdp, toPage({ x: 0, y: 0 }));
      expect(await readSelection(page)).toEqual(devices(c, a, b));
      await expect(page.getByRole('region', { name: '3 markerade', exact: true })).toBeAttached();
      await expect(page.getByText('Håll in för att markera flera.')).toBeAttached();
      await check('three lights selected');

      // A long press on a selected light takes it out again.
      await fingerHold(cdp, toPage({ x: 0, y: 0 }));
      expect(await readSelection(page)).toEqual(devices(c, a));
    });

    // Without a long press a finger drag still pans.
    const before = await page.evaluate(async (url) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: { getState(): { viewport: { x: number; y: number } } };
      };
      return editorStore.getState().viewport;
    }, EDITOR_STORE);
    const start = toPage({ x: -2.5, y: 0.7 });
    await fingerDrag(cdp, start, { x: start.x + 30, y: start.y });
    const after = await page.evaluate(async (url) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: { getState(): { viewport: { x: number; y: number } } };
      };
      return editorStore.getState().viewport;
    }, EDITOR_STORE);
    expect(after.x - before.x).toBeCloseTo(30, 0);
    expect(await readSelection(page)).toEqual(devices(c, a));

    const moved = await worldToPage(page);
    const at = (p: Pt) => moved({ x: ORIGIN.x + p.x, y: ORIGIN.y + p.y });
    await page.touchscreen.tap(at({ x: -3, y: 3 }).x, at({ x: -3, y: 3 }).y);
    expect(await readSelection(page)).toEqual([]);
    await fingerDrag(
      cdp,
      at({ x: -2.5, y: 1 }),
      at({ x: 2.5, y: 2 }),
      async () => {
        expect(await readBox(page)).not.toBeNull();
      },
      { hold: true },
    );
    expect(await readBox(page)).toBeNull();
    expect(await readSelection(page)).toEqual(devices(...outlets));
    await cdp.detach();
  });
});
