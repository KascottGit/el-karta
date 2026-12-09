import { expect, test, type Page } from '@playwright/test';
import { MODEL_STORE, readSelection } from './app-modules';
import { openSynthetic, switchFloor } from './editor';
import { clearOfOverlays, expectStableViewport } from './layout';
import { tapDevice } from './power';
import { firstOnPage, view3dBox, view3dCanvas } from './view3d';

const USE_LINKED = '/src/features/linked/use-linked.ts';

interface TestPort {
  id: string;
  domain: string;
  kind: string;
}
interface TestDevice {
  id: string;
  type: string;
  placement: { kind: string; parentId?: string };
  ports: TestPort[];
}
interface TestConnection {
  kind: string;
  fromPortId: string;
  toPortId: string;
}
interface TestFloor {
  id: string;
  name: string;
  data: { devices: Record<string, TestDevice>; connections: Record<string, TestConnection> };
}
interface Chain {
  floorId: string;
  floorName: string;
  panel: string;
  breaker: string;
  box: string;
  a: string;
  b: string;
  c: string;
}

/**
 * Rewires four outlets of one breaker into breaker → junction box → A → B, with C left beside the
 * box on the breaker; the box and B are taken from `reachable` when given. The synthetic projects
 * feed every load from its breaker.
 */
const makeChain = (page: Page, reachable: readonly string[] | null = null) =>
  page.evaluate(
    async ([url, reachable]) => {
      const { modelStore } = (await import(/* @vite-ignore */ url)) as {
        modelStore: {
          getState(): {
            model: { floors: Record<string, TestFloor> };
            apply(edit: (draft: { floors: Record<string, TestFloor> }) => void): void;
          };
        };
      };
      const { model } = modelStore.getState();
      for (const floor of Object.values(model.floors)) {
        const portOwner = new Map<string, TestDevice>();
        for (const d of Object.values(floor.data.devices)) {
          for (const p of d.ports) portOwner.set(p.id, d);
        }
        const byBreaker = new Map<string, [string, TestDevice][]>();
        for (const [id, c] of Object.entries(floor.data.connections)) {
          const from = portOwner.get(c.fromPortId);
          const to = portOwner.get(c.toPortId);
          if (c.kind !== 'circuit' || from?.type !== 'breaker' || to?.type !== 'outlet') continue;
          if (to.placement.kind === 'container') continue;
          byBreaker.set(from.id, [...(byBreaker.get(from.id) ?? []), [id, to]]);
        }
        const ordered = (loads: [string, TestDevice][]) => {
          if (!reachable) return loads;
          const seen = loads.filter(([, d]) => reachable.includes(d.id));
          const rest = loads.filter(([, d]) => !reachable.includes(d.id));
          return seen.length < 2 ? [] : [...seen.slice(0, 2), ...rest, ...seen.slice(2)];
        };
        const found = [...byBreaker]
          .map(([breakerId, loads]) => [breakerId, ordered(loads)] as const)
          .find(([, loads]) => loads.length >= 4);
        if (!found) continue;
        const [breakerId, loads] = found;
        const [[, box], [, b], [toA, a], [, c]] = loads as [
          [string, TestDevice],
          [string, TestDevice],
          [string, TestDevice],
          [string, TestDevice],
        ];
        const toB = loads[1]![0];
        modelStore.getState().apply((draft) => {
          const devices = draft.floors[floor.id]!.data.devices;
          const connections = draft.floors[floor.id]!.data.connections;
          devices[box.id]!.type = 'junction_box';
          devices[box.id]!.ports.push({ id: `${box.id}-out`, domain: 'power', kind: 'power-out' });
          devices[a.id]!.ports.push({ id: `${a.id}-out`, domain: 'power', kind: 'power-out' });
          connections[toA]!.fromPortId = `${box.id}-out`;
          connections[toB]!.fromPortId = `${a.id}-out`;
        });
        const breaker = floor.data.devices[breakerId]!;
        return {
          floorId: floor.id,
          floorName: floor.name,
          panel: breaker.placement.parentId!,
          breaker: breakerId,
          box: box.id,
          a: a.id,
          b: b.id,
          c: c.id,
        } satisfies Chain;
      }
      return null;
    },
    [MODEL_STORE, reachable] as const,
  );

/** The highlighted set as every view reads it, or null without a focus. */
const currentSet = (page: Page) =>
  page.evaluate(async (url) => {
    const { currentLinked } = (await import(/* @vite-ignore */ url)) as {
      currentLinked: () => {
        set: { focus: string; path: string[]; circuit: string[]; toggles: boolean };
      } | null;
    };
    const linked = currentLinked();
    return linked && { ...linked.set };
  }, USE_LINKED);

/** The outlets on the 3D view's floors that a tap can reach. */
async function reachableOutlets(page: Page): Promise<string[]> {
  const box = await view3dBox(page);
  const drawn = await page.evaluate(async (url) => {
    const { modelStore } = (await import(/* @vite-ignore */ url)) as {
      modelStore: { getState(): { model: { floors: Record<string, TestFloor> } } };
    };
    return Object.values(modelStore.getState().model.floors).flatMap((floor) =>
      Object.values(floor.data.devices).flatMap((d) => {
        if (d.type !== 'outlet') return [];
        const at = window.__view3d?.screenPosition({
          floorId: floor.id,
          collection: 'devices',
          id: d.id,
        });
        return at ? [{ id: d.id, at }] : [];
      }),
    );
  }, MODEL_STORE);
  const free = await clearOfOverlays(page, 24);
  return drawn.filter(({ at }) => free({ x: box.x + at.x, y: box.y + at.y })).map((d) => d.id);
}

const pill = (page: Page) => page.getByTestId('linked-mode');

/** Checks the junction box's set in `downstream` (only A and B) or `both` (plus its parents). */
async function expectBoxSet(page: Page, chain: Chain, mode: 'downstream' | 'both') {
  await expect.poll(async () => (await currentSet(page))?.focus).toBe(chain.box);
  const set = (await currentSet(page))!;
  expect(set.circuit).toEqual([chain.a, chain.b]);
  if (mode === 'downstream') expect(set.path).toEqual([]);
  else expect(set.path.slice(0, 2)).toEqual([chain.breaker, chain.panel]);
  expect([...set.path, ...set.circuit]).not.toContain(chain.c);
  await expect(pill(page)).toHaveText(mode === 'both' ? 'Matar + matas från' : 'Matar');
}

/** The end outlet keeps its lateral view: path, the rest of its circuit, and no pill. */
async function expectEndOutletSet(page: Page, chain: Chain) {
  await expect.poll(async () => (await currentSet(page))?.focus).toBe(chain.b);
  const set = (await currentSet(page))!;
  expect(set.path.slice(0, 4)).toEqual([chain.a, chain.box, chain.breaker, chain.panel]);
  expect(set.circuit).toContain(chain.c);
  expect(set.toggles).toBe(false);
  await expect(pill(page)).toHaveCount(0);
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('in 2D a second tap on a junction box adds what feeds it, and an end outlet stays put', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    const chain = await makeChain(page);
    if (!chain) throw new Error('no breaker with four outlets');
    await switchFloor(page, chain.floorName);

    await expectStableViewport(page, async (check) => {
      await tapDevice(page, chain.box);
      await expectBoxSet(page, chain, 'downstream');
      expect((await pill(page).boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await check('box focused');

      await tapDevice(page, chain.box);
      await expectBoxSet(page, chain, 'both');
      expect(await readSelection(page)).toEqual([{ collection: 'devices', id: chain.box }]);
      await check('box tapped again');

      await pill(page).tap();
      await expectBoxSet(page, chain, 'downstream');
      await pill(page).tap();
      await expectBoxSet(page, chain, 'both');
      await check('pill toggled');

      await tapDevice(page, chain.b);
      await expectEndOutletSet(page, chain);
      await tapDevice(page, chain.b);
      await expectEndOutletSet(page, chain);
      await check('end outlet tapped twice');
    });
  });

  test('in 3D a second tap on a junction box adds what feeds it, and an end outlet stays put', async ({
    page,
  }) => {
    await page.goto('/dev/synthetic/medium?view=3d');
    await expect(view3dCanvas(page)).toBeVisible();
    await page.getByRole('button', { name: 'Zooma till allt' }).click();
    const chain = await makeChain(page, await reachableOutlets(page));
    if (!chain) throw new Error('no breaker with two outlets in view');

    const item = (id: string) => ({ floorId: chain.floorId, collection: 'devices' as const, id });
    const tones = () =>
      page.evaluate(() =>
        [...new Set((window.__view3d?.linked() ?? []).map((d) => d.tone))].sort(),
      );

    await expectStableViewport(page, async (check) => {
      const box = await firstOnPage(page, [item(chain.box)]);
      await page.touchscreen.tap(box.at.x, box.at.y);
      await expectBoxSet(page, chain, 'downstream');
      await expect.poll(tones).toEqual(['circuit']);
      await check('box focused');

      await page.touchscreen.tap(box.at.x, box.at.y);
      await expectBoxSet(page, chain, 'both');
      await expect.poll(tones).toEqual(['circuit', 'path']);
      await check('box tapped again');

      await pill(page).tap();
      await expectBoxSet(page, chain, 'downstream');
      await expect.poll(tones).toEqual(['circuit']);
      await check('pill toggled');

      const end = await firstOnPage(page, [item(chain.b)]);
      await page.touchscreen.tap(end.at.x, end.at.y);
      await expectEndOutletSet(page, chain);
      await page.touchscreen.tap(end.at.x, end.at.y);
      await expectEndOutletSet(page, chain);
      await check('end outlet tapped twice');
    });
  });
});
