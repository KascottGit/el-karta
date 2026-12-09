import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, readSelection, worldToPage } from './app-modules';
import { fixture } from './background';
import { openSynthetic, selectTool, toolbar } from './editor';
import { placePower, readFloor } from './power';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const SCALE = 11;
/** A hall 32 m long, far from the synthetic building; the first light hangs 1 m inside its left end. */
const ROOM = { x: 195, y: 198, w: 32, h: 6 };
const LIGHT = { x: 196, y: 201 };

interface Viewport {
  x: number;
  y: number;
  scale: number;
}

const setView = (page: Page, view: Viewport) =>
  page.evaluate(
    async ([url, v]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: { getState(): { setViewport(v: Viewport): void } };
      };
      editorStore.getState().setViewport(v);
    },
    [EDITOR_STORE, view] as const,
  );

/** Opens the small project with the hall added and in view; returns the view it opened with. */
async function openHall(page: Page): Promise<Viewport> {
  await openSynthetic(page, 'small');
  return page.evaluate(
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
            viewport: { x: number; y: number; scale: number };
            setViewport(v: { x: number; y: number; scale: number }): void;
          };
        };
      };
      const editor = editorStore.getState();
      const opened = { ...editor.viewport };
      const roomId = crypto.randomUUID();
      modelStore.getState().apply((draft) => {
        draft.floors[editor.floorId]!.data['rooms']![roomId] = {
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
      });
      editor.setViewport({
        x: editor.size.width * 0.5 - (room.x + room.w / 2) * scale,
        y: editor.size.height * 0.3 - (at.y + 0) * scale,
        scale,
      });
      return opened;
    },
    [MODEL_STORE, EDITOR_STORE, ROOM, LIGHT, SCALE] as const,
  );
}

const hallLights = async (page: Page) =>
  Object.values((await readFloor(page)).devices)
    .filter((d) => d.type === 'ceiling_light' && d.roomId !== undefined)
    .filter((d) => {
      const at = (d.placement as { at?: { x: number; y: number } }).at;
      return at !== undefined && at.x >= ROOM.x && at.x <= ROOM.x + ROOM.w;
    });

/** The device feeding a load's power-in port, from every floor's and the project's connections. */
const breakerOf = (page: Page, deviceId: string) =>
  page.evaluate(
    async ([url, id]) => {
      type Conn = { fromPortId: string; toPortId: string };
      const { modelStore } = (await import(/* @vite-ignore */ url)) as {
        modelStore: {
          getState(): {
            model: {
              project: { data: { crossFloorConnections: Record<string, Conn> } };
              floors: Record<
                string,
                {
                  data: {
                    devices: Record<string, { ports: { id: string; kind: string }[] }>;
                    connections: Record<string, Conn>;
                  };
                }
              >;
            };
          };
        };
      };
      const { model } = modelStore.getState();
      const owner = new Map<string, string>();
      const connections = Object.values(model.project.data.crossFloorConnections);
      for (const floor of Object.values(model.floors)) {
        connections.push(...Object.values(floor.data.connections));
        for (const [deviceId, d] of Object.entries(floor.data.devices)) {
          for (const port of d.ports) owner.set(port.id, deviceId);
        }
      }
      const powerIn = Object.values(model.floors)
        .flatMap((f) => f.data.devices[id]?.ports ?? [])
        .find((p) => p.kind === 'power-in');
      const c = connections.find((x) => x.toPortId === powerIn?.id);
      return c ? (owner.get(c.fromPortId) ?? null) : null;
    },
    [MODEL_STORE, deviceId] as const,
  );

test('40 lights in a row are placed, named and assigned on a phone; a CSV list becomes a panel view', async ({
  page,
}, testInfo) => {
  const opened = await openHall(page);
  let gestures = 0;
  const started = Date.now();

  // Place one ceiling light.
  gestures += await selectTool(page, 'Elenhet');
  await page
    .getByRole('region', { name: 'Ny elenhet' })
    .getByLabel('Typ')
    .selectOption({ label: 'Taklampa' });
  gestures++;
  const at = (await worldToPage(page))(LIGHT);
  await page.touchscreen.tap(at.x, at.y);
  gestures++;
  await expect.poll(async () => (await hallLights(page)).length).toBe(1);
  const [light] = await hallLights(page);

  await toolbar(page).getByRole('button', { name: 'Välj', exact: true }).tap();
  gestures++;
  await page.touchscreen.tap(at.x, at.y);
  gestures++;
  expect(await readSelection(page)).toEqual([{ collection: 'devices', id: light!.id }]);

  // Upprepa: 40 at 0,75 m.
  const array = page.getByRole('region', { name: 'Upprepa', exact: true });
  await array.getByRole('button', { name: 'Ställ in upprepning' }).dispatchEvent('click');
  await array.getByLabel('Antal').fill('40');
  await array.getByLabel('Antal').press('Enter');
  await array.getByLabel('Avstånd', { exact: true }).fill('0,75');
  await array.getByLabel('Avstånd', { exact: true }).press('Enter');
  await array.getByRole('button', { name: 'Placera 39 kopior' }).dispatchEvent('click');
  gestures += 4;
  await expect.poll(async () => (await readSelection(page)).length).toBe(40);

  // Namnge L{n}.
  const naming = page.getByRole('region', { name: 'Namnge', exact: true });
  await naming.getByLabel('Mall').fill('L{n}');
  await naming.getByLabel('Mall').press('Enter');
  await expect(naming.getByTestId('naming-preview')).toHaveText('L1 … L40');
  await naming.getByRole('button', { name: 'Namnge 40 enheter' }).dispatchEvent('click');
  gestures += 2;

  // Grupp: one breaker for all 40.
  const group = page.getByLabel('Grupp', { exact: true });
  const breaker = (
    await group.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
  ).find((v) => v !== '');
  expect(breaker).toBeTruthy();
  await group.selectOption(breaker!);
  gestures++;
  await expect(group).toHaveValue(breaker!);
  const elapsed = Date.now() - started;

  const lights = await hallLights(page);
  expect(lights).toHaveLength(40);
  const byX = [...lights].sort(
    (a, b) =>
      (a.placement as { at: { x: number } }).at.x - (b.placement as { at: { x: number } }).at.x,
  );
  expect(byX.map((l) => l.label)).toEqual(Array.from({ length: 40 }, (_, k) => `L${k + 1}`));
  for (const l of lights) expect(await breakerOf(page, l.id)).toBe(breaker);

  testInfo.annotations.push({
    type: 'done-when',
    description: `40 lights: ${gestures} gestures, ${(elapsed / 1000).toFixed(1)} s scripted`,
  });
  process.stdout.write(`done-when: 40 lights, ${gestures} gestures, ${elapsed} ms scripted\n`);
  expect(elapsed).toBeLessThan(60_000);

  // A circuit list in CSV becomes a panel view.
  await setView(page, opened);
  await placePower(page, 'Huvudcentral');
  const list = page.getByRole('region', { name: 'Säkringar', exact: true });
  await list.getByRole('button', { name: 'Importera' }).tap();
  const sheet = page.getByTestId('circuit-import-sheet');
  await sheet.getByLabel('Fil (CSV)').setInputFiles(fixture('gruppforteckning-excel.csv'));
  await expect(sheet.getByText('16 rader importeras')).toBeVisible();
  await sheet.getByRole('button', { name: 'Importera' }).tap();
  await expect(sheet).toHaveCount(0);
  await expect(list.getByRole('listitem')).toHaveCount(16);
  await expect(list.getByRole('button', { name: /^F5 · 16 A · 3-polig · Spis/ })).toBeVisible();
});
