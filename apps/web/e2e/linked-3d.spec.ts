import { expect, test, type Page } from '@playwright/test';
import type { View3dLinkedDevice } from '../src/features/view3d/dev-hook-types';
import { EDITOR_STORE, MODEL_STORE, readSelection } from './app-modules';
import { firstOnPage, view3dBuilds, view3dCanvas, view3dHighlighted } from './view3d';

const USE_LINKED = '/src/features/linked/use-linked.ts';
const LINKED_STORE = '/src/features/linked/linked-store.ts';

interface TestFloor {
  id: string;
  data: { devices: Record<string, { id: string; type: string; placement: { kind: string } }> };
}
type Tone = View3dLinkedDevice['tone'];
type TestLinks = Record<Tone, string[]>;

/**
 * The outlets on the editor's floor whose linked set has drawn devices on another floor, each with
 * the devices the 3D view should highlight (breakers sit in their panel and have no mesh).
 */
const outletsLinkedAcrossFloors = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl, useUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState: () => {
            model: { floors: Record<string, TestFloor> };
            graph: { graph: unknown };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState: () => { floorId: string } };
      };
      const { linkedOf } = (await import(/* @vite-ignore */ useUrl)) as {
        linkedOf: (
          model: unknown,
          graph: unknown,
          id: string,
        ) => { byFloor: Map<string, TestLinks> } | null;
      };
      const { model, graph } = modelStore.getState();
      const floor = model.floors[editorStore.getState().floorId]!;
      return Object.values(floor.data.devices)
        .filter((d) => d.type === 'outlet' && d.placement.kind !== 'container')
        .flatMap((outlet) => {
          const linked = linkedOf(model, graph.graph, outlet.id);
          if (!linked) return [];
          const expected = [...linked.byFloor].flatMap(([floorId, links]) =>
            (['path', 'circuit', 'control'] as const).flatMap((tone) =>
              links[tone]
                .filter(
                  (id) => model.floors[floorId]!.data.devices[id]!.placement.kind !== 'container',
                )
                .map((id) => ({ floorId, tone, id })),
            ),
          );
          const floors = new Set(expected.map((d) => d.floorId));
          return floors.size > 1 ? [{ floorId: floor.id, id: outlet.id, expected }] : [];
        });
    },
    [MODEL_STORE, EDITOR_STORE, USE_LINKED] as const,
  );

const readFocus = (page: Page) =>
  page.evaluate(async (url) => {
    const { linkedStore } = (await import(/* @vite-ignore */ url)) as {
      linkedStore: { getState: () => { focus: string | null } };
    };
    return linkedStore.getState().focus;
  }, LINKED_STORE);

const view3dLinked = (page: Page) => page.evaluate(() => window.__view3d?.linked() ?? []);

const byId = (a: View3dLinkedDevice, b: View3dLinkedDevice) => a.id.localeCompare(b.id);

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('tapping an outlet in 3D highlights its linked set on every drawn floor', async ({
    page,
  }) => {
    await page.goto('/dev/synthetic/medium?view=3d');
    await expect(view3dCanvas(page)).toBeVisible();
    await page.getByRole('button', { name: 'Våningar' }).click();
    await page.getByRole('radio', { name: 'Alla våningar' }).check();
    await page.getByRole('checkbox', { name: 'Isärdragen' }).check();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Zooma till allt' }).click();

    const outlets = await outletsLinkedAcrossFloors(page);
    expect(outlets.length).toBeGreaterThan(0);
    expect(await view3dLinked(page)).toEqual([]);
    const builds = await view3dBuilds(page);

    const { item, at } = await firstOnPage(
      page,
      outlets.map(({ floorId, id }) => ({ floorId, collection: 'devices' as const, id })),
    );
    await page.touchscreen.tap(at.x, at.y);

    const outlet = outlets.find((o) => o.id === item.id)!;
    expect(await readSelection(page)).toEqual([{ collection: 'devices', id: outlet.id }]);
    expect(await readFocus(page)).toBe(outlet.id);
    // The focus keeps the selection highlight; the rest of its set is drawn in the three tones.
    await expect.poll(() => view3dHighlighted(page)).toEqual([item]);
    await expect
      .poll(async () => (await view3dLinked(page)).sort(byId))
      .toEqual([...outlet.expected].sort(byId));
    const floors = new Set((await view3dLinked(page)).map((d) => d.floorId));
    expect(floors.size).toBeGreaterThanOrEqual(2);
    expect((await view3dLinked(page)).some((d) => d.tone === 'path')).toBe(true);
    // Focusing builds no floor meshes.
    expect(await view3dBuilds(page)).toEqual(builds);

    await page.keyboard.press('Escape');
    await expect.poll(() => view3dLinked(page)).toEqual([]);
  });
});
