import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, worldToPage, type Pt } from './app-modules';
import { openSynthetic } from './editor';
import { fingerHold } from './input';
import { expectStableViewport } from './layout';

const SCALE = 60;
const ORIGIN = { x: 200, y: 200 };
/** Offsets in metres of five outlets in a row; the selection below is made in another order. */
const XS = [-2, -1, 0, 1, 2];

async function outletsAt(page: Page) {
  await openSynthetic(page, 'small');
  const ids = await page.evaluate(
    async ([modelUrl, editorUrl, origin, scale, xs]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            apply(
              edit: (draft: {
                floors: Record<string, { data: { devices: Record<string, unknown> } }>;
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
      const devices = xs.map((dx) => ({
        id: crypto.randomUUID(),
        domain: 'power',
        type: 'outlet',
        label: '',
        placement: { kind: 'floor', at: { x: origin.x + dx, y: origin.y } },
        props: {},
        ports: [],
        provenance: { status: 'manual' },
      }));
      const editor = editorStore.getState();
      modelStore.getState().apply((draft) => {
        for (const d of devices) draft.floors[editor.floorId]!.data.devices[d.id] = d;
      });
      editor.setViewport({
        x: editor.size.width * 0.5 - origin.x * scale,
        y: editor.size.height * 0.25 - origin.y * scale,
        scale,
      });
      return devices.map((d) => d.id);
    },
    [MODEL_STORE, EDITOR_STORE, ORIGIN, SCALE, XS] as const,
  );
  return { ids, toPage: await worldToPage(page) };
}

const labels = (page: Page, ids: string[]) =>
  page.evaluate(
    async ([url, ids]) => {
      const { modelStore } = (await import(/* @vite-ignore */ url)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<string, { data: { devices: Record<string, { label: string }> } }>;
            };
          };
        };
      };
      const floors = Object.values(modelStore.getState().model.floors);
      return ids.map((id) => floors.find((f) => id in f.data.devices)!.data.devices[id]!.label);
    },
    [MODEL_STORE, ids] as const,
  );

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('five outlets are named UC2-F1 to UC2-F5 along the row, and one undo restores them', async ({
    page,
  }) => {
    const { ids, toPage } = await outletsAt(page);
    const cdp = await page.context().newCDPSession(page);
    const spot = (i: number): Pt => toPage({ x: ORIGIN.x + XS[i]!, y: ORIGIN.y });

    await expectStableViewport(page, async (check) => {
      // Selected out of order, so the row order is what numbers them.
      const first = spot(3);
      await page.touchscreen.tap(first.x, first.y);
      for (const i of [1, 4, 0, 2]) await fingerHold(cdp, spot(i));
      const panel = page.getByRole('region', { name: 'Namnge', exact: true });
      await expect(panel).toBeAttached();
      await check('naming panel open');

      const pattern = panel.getByLabel('Mall');
      await pattern.fill('UC2-F{n}');
      await pattern.press('Enter');
      await expect(panel.getByTestId('naming-preview')).toHaveText('UC2-F1 … UC2-F5');
      await panel.getByRole('button', { name: 'Namnge 5 enheter' }).dispatchEvent('click');
    });
    await cdp.detach();

    expect(await labels(page, ids)).toEqual(['UC2-F1', 'UC2-F2', 'UC2-F3', 'UC2-F4', 'UC2-F5']);

    await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
    expect(await labels(page, ids)).toEqual(['', '', '', '', '']);
  });
});
