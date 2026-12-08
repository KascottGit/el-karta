import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, readSelection, worldToPage } from './app-modules';
import { openSynthetic } from './editor';
import { expectStableViewport } from './layout';

const SCALE = 25;
/** A room far from the synthetic building: 14 m wide, 6 m deep. The light hangs 1 m inside its left edge. */
const ROOM = { x: 195, y: 198, w: 14, h: 6 };
const LIGHT = { x: 196, y: 201 };

interface Light {
  label: string;
  x: number;
  y: number;
  roomId?: string;
}

async function openRoom(page: Page) {
  await openSynthetic(page, 'small');
  const lightId = await page.evaluate(
    async ([modelUrl, editorUrl, room, at, scale]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            apply(
              edit: (draft: {
                floors: Record<string, { data: Record<string, Record<string, unknown>> }>;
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
      const editor = editorStore.getState();
      const roomId = crypto.randomUUID();
      const lightId = crypto.randomUUID();
      modelStore.getState().apply((draft) => {
        const data = draft.floors[editor.floorId]!.data;
        data['rooms']![roomId] = {
          id: roomId,
          name: 'Hall',
          type: 'other',
          polygon: [
            { x: room.x, y: room.y },
            { x: room.x + room.w, y: room.y },
            { x: room.x + room.w, y: room.y + room.h },
            { x: room.x, y: room.y + room.h },
          ],
          provenance: { status: 'manual' },
        };
        data['devices']![lightId] = {
          id: lightId,
          domain: 'power',
          type: 'ceiling_light',
          label: 'Lampa',
          roomId,
          placement: { kind: 'ceiling', roomId, at },
          props: {},
          ports: [
            { id: crypto.randomUUID(), domain: 'power', kind: 'power-in' },
            { id: crypto.randomUUID(), domain: 'power', kind: 'control-in' },
          ],
          provenance: { status: 'manual' },
        };
      });
      editor.setViewport({
        x: editor.size.width * 0.5 - (room.x + room.w / 2) * scale,
        y: editor.size.height * 0.3 - (room.y + room.h / 2) * scale,
        scale,
      });
      return lightId;
    },
    [MODEL_STORE, EDITOR_STORE, ROOM, LIGHT, SCALE] as const,
  );
  return { lightId, toPage: await worldToPage(page) };
}

const lightsOf = (page: Page) =>
  page.evaluate(async (url) => {
    const { modelStore } = (await import(/* @vite-ignore */ url)) as {
      modelStore: {
        getState(): {
          model: {
            floors: Record<
              string,
              { data: { devices: Record<string, { type: string; label: string }> } }
            >;
          };
        };
      };
    };
    const lights: Light[] = [];
    for (const floor of Object.values(modelStore.getState().model.floors)) {
      for (const d of Object.values(floor.data.devices)) {
        const { placement } = d as unknown as {
          placement: { kind: string; at?: { x: number; y: number } };
        };
        if (d.type === 'ceiling_light' && placement.at) {
          lights.push({ label: d.label, x: placement.at.x, y: placement.at.y });
        }
      }
    }
    return lights.filter((l) => l.y === 201).sort((a, b) => a.x - b.x);
  }, MODEL_STORE);

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a ceiling light becomes a row of ten on its breaker, named and grouped together', async ({
    page,
  }) => {
    const { lightId, toPage } = await openRoom(page);
    await expectStableViewport(page, async (check) => {
      const at = toPage(LIGHT);
      await page.touchscreen.tap(at.x, at.y);
      expect(await readSelection(page)).toEqual([{ collection: 'devices', id: lightId }]);

      // Put the one light on a breaker first, so its copies must follow.
      const group = page.getByLabel('Grupp', { exact: true });
      const breaker = (
        await group
          .locator('option')
          .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
      ).find((v) => v !== '');
      expect(breaker).toBeTruthy();
      await group.selectOption(breaker!);

      const panel = page.getByRole('region', { name: 'Upprepa', exact: true });
      await panel.getByRole('button', { name: 'Ställ in upprepning' }).dispatchEvent('click');
      await panel.getByLabel('Antal').fill('10');
      await panel.getByLabel('Antal').press('Enter');
      await panel.getByLabel('Avstånd', { exact: true }).fill('1,2');
      await panel.getByLabel('Avstånd', { exact: true }).press('Enter');
      await expect(panel.getByRole('button', { name: 'Placera 9 kopior' })).toBeEnabled();
      await expect(panel.getByTestId('array-skipped')).toHaveCount(0);
      await check('array panel open');

      await panel.getByRole('button', { name: 'Placera 9 kopior' }).dispatchEvent('click');
      await expect.poll(async () => (await readSelection(page)).length).toBe(10);
      const lights = await lightsOf(page);
      expect(lights.map((l) => Math.round((l.x - LIGHT.x) * 10) / 10)).toEqual(
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => Math.round(k * 12) / 10),
      );
      await check('row placed');

      // Namnge and Grupp now apply to the whole row.
      const naming = page.getByRole('region', { name: 'Namnge', exact: true });
      await naming.getByLabel('Mall').fill('E{n:2}');
      await naming.getByLabel('Mall').press('Enter');
      await expect(naming.getByTestId('naming-preview')).toHaveText('E01 … E10');
      await naming.getByRole('button', { name: 'Namnge 10 enheter' }).dispatchEvent('click');
      expect((await lightsOf(page)).map((l) => l.label)).toEqual(
        ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'].map((n) => `E${n}`),
      );
      // Ten selected lights share the breaker the original was on.
      await expect(page.getByLabel('Grupp', { exact: true })).toHaveValue(breaker!);
    });
  });

  test('one undo removes every copy', async ({ page }) => {
    const { lightId, toPage } = await openRoom(page);
    const at = toPage(LIGHT);
    await page.touchscreen.tap(at.x, at.y);
    expect(await readSelection(page)).toEqual([{ collection: 'devices', id: lightId }]);
    const panel = page.getByRole('region', { name: 'Upprepa', exact: true });
    await panel.getByRole('button', { name: 'Ställ in upprepning' }).dispatchEvent('click');
    await panel.getByRole('button', { name: 'Placera 4 kopior' }).dispatchEvent('click');
    await expect.poll(async () => (await lightsOf(page)).length).toBe(5);
    await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
    await expect.poll(async () => (await lightsOf(page)).length).toBe(1);
  });
});
