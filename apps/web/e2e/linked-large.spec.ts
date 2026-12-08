import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE } from './app-modules';
import { view3dCanvas } from './view3d';

const USE_LINKED = '/src/features/linked/use-linked.ts';

// Timing depends on the machine, so the budget is only asserted on request (PERF_BUDGET=1);
// otherwise the number is reported and a loose bound guards against gross regressions.
const STRICT = Boolean(process.env['PERF_BUDGET']);
const BUDGET_MS = STRICT ? 250 : 1000;

interface TestFloor {
  id: string;
  data: { devices: Record<string, { id: string; type: string; placement: { kind: string } }> };
}

/** An outlet on the open floor whose path reaches a main panel, preferably on another floor. */
const pickOutlet = (page: Page) =>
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
        ) => { set: { path: string[]; circuit: string[] } } | null;
      };
      const { model, graph } = modelStore.getState();
      const floorOf = (id: string) => Object.values(model.floors).find((f) => f.data.devices[id])!;
      const floor = model.floors[editorStore.getState().floorId]!;
      let fallback = null;
      for (const outlet of Object.values(floor.data.devices)) {
        if (outlet.type !== 'outlet') continue;
        const set = linkedOf(model, graph.graph, outlet.id)?.set;
        const root = set?.path.at(-1);
        if (!set || !root || set.circuit.length === 0) continue;
        const rootFloor = floorOf(root);
        if (rootFloor.data.devices[root]!.type !== 'main_panel') continue;
        const found = {
          id: outlet.id,
          circuit: set.circuit,
          root,
          crossFloor: rootFloor.id !== floor.id,
        };
        if (found.crossFloor) return found;
        fallback ??= found;
      }
      return fallback;
    },
    [MODEL_STORE, EDITOR_STORE, USE_LINKED] as const,
  );

test('clicking an outlet in the large project highlights its path and circuit in 2D and 3D within budget', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/dev/synthetic/large?view=split');
  await expect(page.getByTestId('floor-editor-canvas').locator('canvas').first()).toBeVisible();
  await expect(view3dCanvas(page)).toBeVisible();
  await page.getByRole('button', { name: 'Våningar' }).click();
  await page.getByRole('radio', { name: 'Alla våningar' }).check();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);

  const outlet = (await pickOutlet(page))!;
  expect(outlet).not.toBeNull();

  // From the selection to the first frame where the 3D view has drawn the linked set; the 2D
  // rings render in the same React commit, before that frame.
  const ms = await page.evaluate(
    async ([editorUrl, id]) => {
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState: () => { select: (s: unknown[]) => void } };
      };
      const start = performance.now();
      editorStore.getState().select([{ collection: 'devices', id }]);
      for (;;) {
        await new Promise((r) => requestAnimationFrame(r));
        if ((window.__view3d?.linked() ?? []).length > 0) return performance.now() - start;
      }
    },
    [EDITOR_STORE, outlet.id] as const,
  );
  process.stdout.write(
    `select + highlight, large project: ${ms.toFixed(0)} ms (main panel on ${outlet.crossFloor ? 'another' : 'the same'} floor)\n`,
  );
  await test.info().attach('select-highlight.json', {
    body: JSON.stringify({ ms }),
    contentType: 'application/json',
  });
  expect(ms).toBeLessThan(BUDGET_MS);

  const linked3d = await page.evaluate(() => window.__view3d?.linked() ?? []);
  const ids = new Set(linked3d.map((d) => d.id));
  expect(ids.has(outlet.root)).toBe(true);
  expect(outlet.circuit.some((id) => ids.has(id))).toBe(true);
  if (outlet.crossFloor) {
    expect(new Set(linked3d.map((d) => d.floorId)).size).toBeGreaterThanOrEqual(2);
    // 2D: the floor chip offers the main panel's floor.
    await expect(page.getByTestId('canvas-floats').getByRole('button').first()).toBeVisible();
  }
});
