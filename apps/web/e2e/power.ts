import type { Page } from '@playwright/test';
import { EDITOR_STORE, readOpenFloor, worldToPage, type Pt } from './app-modules';
import { deviceAt, type Device, type Wall } from './devices-fixtures';
import { selectTool } from './editor';

export type PowerDevice = Device & { props: Record<string, unknown> };
export interface PowerFloor {
  walls: Record<string, Wall>;
  devices: Record<string, PowerDevice>;
}

export const readFloor = (page: Page) => readOpenFloor<PowerFloor>(page, ['walls', 'devices']);
export const propsOf = async (page: Page, id: string) => (await readFloor(page)).devices[id]?.props;

/** Taps along the walls, clear of every device, until a device of a new id appears. */
export async function placeOnWall(page: Page): Promise<PowerDevice> {
  const sheet = page.getByRole('region', { name: 'Egenskaper' });
  // A focused field opens the sheet to full height over the plan; shrink it to reach the walls.
  while ((await sheet.getAttribute('data-snap')) !== 'peek') {
    await sheet.getByRole('button', { name: 'Ändra panelens storlek' }).tap();
  }
  const before = await readFloor(page);
  const marks = Object.values(before.devices).flatMap((d) => deviceAt(before.walls, d) ?? []);
  const toPage = await worldToPage(page);
  for (const wall of Object.values(before.walls)) {
    for (const t of [0.5, 0.3, 0.7, 0.15, 0.85, 0.4, 0.6, 0.2, 0.8]) {
      const at = {
        x: wall.a.x + (wall.b.x - wall.a.x) * t,
        y: wall.a.y + (wall.b.y - wall.a.y) * t,
      };
      if (marks.some((m) => Math.hypot(m.x - at.x, m.y - at.y) < 0.6)) continue;
      const p = toPage(at);
      await page.touchscreen.tap(p.x, p.y);
      const added = Object.values((await readFloor(page)).devices).find(
        (d) => !(d.id in before.devices),
      );
      if (added) return added;
    }
  }
  throw new Error('no wall to place on');
}

/** Chooses the power type in the tool panel and places one on a wall of the open floor. */
export async function placePower(page: Page, typeName: string): Promise<PowerDevice> {
  await selectTool(page, 'Elenhet');
  await page
    .getByRole('region', { name: 'Ny elenhet' })
    .getByLabel('Typ')
    .selectOption({ label: typeName });
  return placeOnWall(page);
}

/** Names the selected device through its "Namn" field. */
export async function nameSelected(page: Page, name: string) {
  const field = page
    .getByRole('region', { name: 'Egenskaper' })
    .getByLabel('Namn', { exact: true });
  await field.fill(name);
  await field.press('Enter');
}

/**
 * Picks a source in a "Grupp" or "Matas från" select: the breaker at 1-based `slot` of the panel
 * named `panel` (the option group reads "<panel> · <floor>").
 */
export async function pickSource(
  page: Page,
  field: 'Grupp' | 'Matas från',
  panel: string,
  slot: number,
) {
  const select = page
    .getByRole('region', { name: 'Egenskaper' })
    .getByLabel(field, { exact: true });
  const value = await select.locator('option').evaluateAll(
    (options, [name, n]) => {
      const wanted = options.find(
        (o) =>
          (o.parentElement?.getAttribute('label') ?? '').startsWith(`${name} ·`) &&
          o.textContent.startsWith(`F${n}`),
      );
      return wanted?.getAttribute('value') ?? null;
    },
    [panel, slot] as [string, number],
  );
  if (!value) throw new Error(`no breaker F${String(slot)} of ${panel}`);
  await select.selectOption(value);
}

/** Centres the view on a plan point in the upper part of the canvas, clear of the sheet. */
const viewAt = (page: Page, at: Pt, scale = 80) =>
  page.evaluate(
    async ([url, point, s]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: {
          getState(): {
            size: { width: number; height: number };
            setViewport(v: { x: number; y: number; scale: number }): void;
          };
        };
      };
      const editor = editorStore.getState();
      editor.setViewport({
        x: editor.size.width / 2 - point.x * s,
        y: editor.size.height / 4 - point.y * s,
        scale: s,
      });
    },
    [EDITOR_STORE, at, scale] as const,
  );

/** Brings a device of the open floor into view and taps its marker. */
export async function tapDevice(page: Page, id: string) {
  const floor = await readFloor(page);
  const device = floor.devices[id];
  const at = device && deviceAt(floor.walls, device);
  if (!at) throw new Error(`no marker for ${id}`);
  await viewAt(page, at);
  const p = (await worldToPage(page))(at);
  await page.touchscreen.tap(p.x, p.y);
}
