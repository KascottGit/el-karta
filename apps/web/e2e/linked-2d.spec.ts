import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE } from './app-modules';
import { openSynthetic, runAction, switchFloor } from './editor';
import { expectStableViewport } from './layout';
import { tapDevice } from './power';

const LINKED_MODULES = {
  use: '/src/features/linked/use-linked.ts',
  store: '/src/features/linked/linked-store.ts',
  openChild: '/src/features/containers/open-child-store.ts',
};

interface Pick {
  id: string;
  circuit: number;
  control: number;
  pathMarked: number;
  otherFloors: Record<string, number>;
}

interface TestFloor {
  id: string;
  name: string;
  data: { devices: Record<string, { id: string; type: string; placement: { kind: string } }> };
}
interface TestLinks {
  path: string[];
  circuit: string[];
  control: string[];
}
interface TestLinked {
  byFloor: Map<string, TestLinks>;
}
interface TestShape {
  sceneFunc: () => ((context: object, node: TestShape) => void) | undefined;
  strokeWidth: () => number;
  stroke: () => unknown;
}

/** The first device of `type` on the floor named `floorName` that has what the test needs. */
const pickDevice = (page: Page, floorName: string, type: string, need: 'circuit' | 'control') =>
  page.evaluate(
    async ([modelUrl, useUrl, floorName, type, need]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState: () => {
            model: { floors: Record<string, TestFloor> };
            graph: { graph: unknown };
          };
        };
      };
      const { linkedOf } = (await import(/* @vite-ignore */ useUrl)) as {
        linkedOf: (model: unknown, graph: unknown, id: string) => TestLinked | null;
      };
      const { model, graph } = modelStore.getState();
      const floor = Object.values(model.floors).find((f) => f.name === floorName)!;
      const ringed = (on: TestFloor, ids: string[]) =>
        ids.filter((id) => on.data.devices[id]?.placement.kind !== 'container').length;
      for (const device of Object.values(floor.data.devices)) {
        if (device.type !== type) continue;
        const linked = linkedOf(model, graph.graph, device.id);
        const here = linked?.byFloor.get(floor.id);
        if (!linked || !here || here[need].length === 0) continue;
        const otherFloors: Record<string, number> = {};
        for (const [floorId, links] of linked.byFloor) {
          const other = model.floors[floorId]!;
          if (other.id !== floor.id) {
            otherFloors[other.name] = ringed(other, [
              ...links.path,
              ...links.circuit,
              ...links.control,
            ]);
          }
        }
        return {
          id: device.id,
          circuit: ringed(floor, here.circuit),
          control: ringed(floor, here.control),
          pathMarked: ringed(floor, here.path),
          otherFloors,
        };
      }
      return null;
    },
    [MODEL_STORE, LINKED_MODULES.use, floorName, type, need] as const,
  ) as Promise<Pick | null>;

/** How many rings of each stroke colour the overlay layer draws, found by running the rings' draw functions. */
const ringCounts = (page: Page) =>
  page.evaluate(() => {
    const konva = (
      window as unknown as { Konva: { stages: { find: (s: string) => TestShape[] }[] } }
    ).Konva;
    const counts: Record<string, number> = {};
    for (const shape of konva.stages[0]!.find('Shape')) {
      const draw = shape.sceneFunc();
      if (!draw || shape.strokeWidth() !== 3) continue;
      let rings = 0;
      draw(
        {
          beginPath: () => undefined,
          moveTo: () => {
            rings++;
          },
          arc: () => undefined,
          strokeShape: () => undefined,
        },
        shape,
      );
      const stroke = String(shape.stroke());
      counts[stroke] = (counts[stroke] ?? 0) + rings;
    }
    return counts;
  });

const focusId = (page: Page) =>
  page.evaluate(async (url) => {
    const { linkedStore } = (await import(/* @vite-ignore */ url)) as {
      linkedStore: { getState(): { focus: string | null } };
    };
    return linkedStore.getState().focus;
  }, LINKED_MODULES.store);

const openBreaker = (page: Page) =>
  page.evaluate(async (url) => {
    const { openChildStore } = (await import(/* @vite-ignore */ url)) as {
      openChildStore: { getState(): { open: { childId: string } | null } };
    };
    return openChildStore.getState().open?.childId ?? null;
  }, LINKED_MODULES.openChild);

const openFloorName = (page: Page) =>
  page.evaluate(
    async ([editorUrl, modelUrl]) => {
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: { getState(): { model: { floors: Record<string, { name: string }> } } };
      };
      return modelStore.getState().model.floors[editorStore.getState().floorId]!.name;
    },
    [EDITOR_STORE, MODEL_STORE] as const,
  );

const LIGHT_RINGS = { path: '#c026d3', circuit: '#65a30d', control: '#0891b2' };

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('an outlet rings its panel and circuit, and the chip follows the focus to the panel’s floor', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    await switchFloor(page, 'Plan 2');
    const outlet = await pickDevice(page, 'Plan 2', 'outlet', 'circuit');
    if (!outlet) throw new Error('no outlet with a circuit');
    expect(outlet.otherFloors['Plan 1']).toBeGreaterThan(0);

    await expectStableViewport(page, async (check) => {
      await tapDevice(page, outlet.id);
      await expect.poll(() => focusId(page)).toBe(outlet.id);
      await expect
        .poll(() => ringCounts(page))
        .toMatchObject({
          [LIGHT_RINGS.circuit]: outlet.circuit,
          [LIGHT_RINGS.path]: outlet.pathMarked,
        });
      expect(outlet.circuit).toBeGreaterThan(0);
      await check('outlet focused');

      const chip = page.getByRole('button', {
        name: `${String(outlet.otherFloors['Plan 1'])} på Plan 1`,
      });
      await expect(chip).toBeVisible();
      expect((await chip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await check('chip shown');

      await chip.tap();
      await expect.poll(() => openFloorName(page)).toBe('Plan 1');
      expect(await focusId(page)).toBe(outlet.id);
      await expect
        .poll(async () => (await ringCounts(page))[LIGHT_RINGS.path])
        .toBe(outlet.otherFloors['Plan 1']);
      await expect(page.getByRole('button', { name: /på Plan 1$/ })).toHaveCount(0);
      await check('chip opened the floor');
    });
  });

  test('a light rings its switch', async ({ page }) => {
    await openSynthetic(page, 'medium');
    await switchFloor(page, 'Plan 1');
    const light = await pickDevice(page, 'Plan 1', 'ceiling_light', 'control');
    if (!light) throw new Error('no light with a switch');
    await tapDevice(page, light.id);
    await expect.poll(() => focusId(page)).toBe(light.id);
    await expect
      .poll(async () => (await ringCounts(page))[LIGHT_RINGS.control])
      .toBe(light.control);
    expect(light.control).toBeGreaterThan(0);
  });

  test('the panel tree and breaker list mark the path and jump with the focus', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    await switchFloor(page, 'Plan 2');
    const outlet = await pickDevice(page, 'Plan 2', 'outlet', 'circuit');
    if (!outlet) throw new Error('no outlet with a circuit');
    await tapDevice(page, outlet.id);
    await expect.poll(() => focusId(page)).toBe(outlet.id);

    await runAction(page, 'Centraler');
    const tree = page.getByRole('region', { name: 'Centraler', exact: true });
    const marked = tree.locator('[data-link="path"]');
    await expect(marked.first()).toBeVisible();
    expect(await marked.count()).toBeGreaterThanOrEqual(2);
    await marked.last().tap();
    await expect(tree).toHaveCount(0);
    expect(await focusId(page)).not.toBe(outlet.id);

    const list = page.getByRole('region', { name: 'Säkringar', exact: true });
    await expect(list).toBeVisible();
    await list.getByRole('button', { name: /^F\d/ }).first().tap();
    await expect.poll(() => openBreaker(page)).not.toBeNull();
    expect(await focusId(page)).toBe(await openBreaker(page));
  });
});
