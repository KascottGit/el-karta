import type { Page } from '@playwright/test';
import { readOpenFloor, worldToPage } from './app-modules';
import { deviceAt, type Device, type Wall } from './devices-fixtures';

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
    for (const t of [0.5, 0.3, 0.7]) {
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
