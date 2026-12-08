import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE } from './app-modules';
import { openSynthetic } from './editor';
import { expectStableViewport } from './layout';

const MODULES = {
  use: '/src/features/linked/use-linked.ts',
  openChild: '/src/features/containers/open-child-store.ts',
};
const CIRCUIT_RING = '#65a30d';

interface TestDevice {
  id: string;
  label: string;
  type: string;
  props: Record<string, unknown>;
  placement: { kind: string; parentId?: string };
}
interface TestFloor {
  id: string;
  name: string;
  data: { devices: Record<string, TestDevice> };
}
interface TestShape {
  sceneFunc: () => ((context: object, node: TestShape) => void) | undefined;
  strokeWidth: () => number;
  stroke: () => unknown;
}

interface Target {
  id: string;
  label: string;
  circuit: string;
  panelId: string;
  floorId: string;
  floorName: string;
  ringed: number;
}

/** A breaker with a circuit label whose circuit has loads on its own panel's floor. */
const pickBreaker = (page: Page) =>
  page.evaluate(
    async ([modelUrl, useUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState: () => {
            model: { floors: Record<string, TestFloor> };
            graph: { graph: unknown };
          };
        };
      };
      const { linkedOf } = (await import(/* @vite-ignore */ useUrl)) as {
        linkedOf: (
          model: unknown,
          graph: unknown,
          id: string,
        ) => { byFloor: Map<string, { circuit: string[] }> } | null;
      };
      const { model, graph } = modelStore.getState();
      for (const floor of Object.values(model.floors)) {
        for (const d of Object.values(floor.data.devices)) {
          const circuit = d.props['circuit'];
          if (d.type !== 'breaker' || typeof circuit !== 'string' || circuit.startsWith('Matning'))
            continue;
          const here = linkedOf(model, graph.graph, d.id)?.byFloor.get(floor.id);
          const ringed =
            here?.circuit.filter((id) => floor.data.devices[id]?.placement.kind !== 'container')
              .length ?? 0;
          if (ringed === 0) continue;
          return {
            id: d.id,
            label: d.label,
            circuit,
            panelId: d.placement.parentId!,
            floorId: floor.id,
            floorName: floor.name,
            ringed,
          };
        }
      }
      return null;
    },
    [MODEL_STORE, MODULES.use] as const,
  ) as Promise<Target | null>;

const ringCount = (page: Page) =>
  page.evaluate((stroke) => {
    const konva = (
      window as unknown as { Konva: { stages: { find: (s: string) => TestShape[] }[] } }
    ).Konva;
    let rings = 0;
    for (const shape of konva.stages[0]!.find('Shape')) {
      const draw = shape.sceneFunc();
      if (!draw || shape.strokeWidth() !== 3 || String(shape.stroke()) !== stroke) continue;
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
    }
    return rings;
  }, CIRCUIT_RING);

const editorState = (page: Page) =>
  page.evaluate(
    async ([editorUrl, childUrl]) => {
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: {
          getState(): {
            floorId: string;
            selection: { id: string }[];
            viewport: { scale: number };
          };
        };
      };
      const { openChildStore } = (await import(/* @vite-ignore */ childUrl)) as {
        openChildStore: { getState(): { open: { containerId: string; childId: string } | null } };
      };
      const s = editorStore.getState();
      return {
        floorId: s.floorId,
        selected: s.selection.map((i) => i.id),
        scale: s.viewport.scale,
        open: openChildStore.getState().open,
      };
    },
    [EDITOR_STORE, MODULES.openChild] as const,
  );

/** Gives the open floor a 6 × 6 grid of 3 m, labelled A–F and 1–6, as the grid tool would. */
const addGrid = (page: Page) =>
  page.evaluate(
    async ([modelUrl, editorUrl]) => {
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            apply(edit: (draft: { floors: Record<string, { data: object }> }) => void): void;
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string } };
      };
      const lines = (labels: string[]) => labels.map((label, i) => ({ label, pos: i * 3 }));
      const floorId = editorStore.getState().floorId;
      modelStore.getState().apply((draft) => {
        draft.floors[floorId]!.data = {
          ...draft.floors[floorId]!.data,
          grid: {
            xLines: lines(['A', 'B', 'C', 'D', 'E', 'F']),
            yLines: lines(['1', '2', '3', '4', '5', '6']),
          },
        };
      });
    },
    [MODEL_STORE, EDITOR_STORE] as const,
  );

const openSearch = async (page: Page) => {
  await page.getByRole('button', { name: 'Sök', exact: true }).tap();
  await expect(page.getByTestId('search-sheet')).toBeVisible();
};

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a circuit label finds its breaker; the panel opens on its floor with the breaker open and the circuit ringed', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    const target = await pickBreaker(page);
    if (!target) throw new Error('no breaker with a circuit on its floor');

    await expectStableViewport(page, async (check) => {
      await openSearch(page);
      await check('search open');
      await page
        .getByRole('searchbox', { name: 'Sökord' })
        .fill(`${target.circuit} ${target.label}`);
      const group = page.getByRole('region', { name: 'Säkringar' });
      const result = group.getByRole('button').first();
      await expect(result).toContainText(target.label);
      expect((await result.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await result.tap();
      await expect(page.getByTestId('search-sheet')).toHaveCount(0);

      await expect
        .poll(() => editorState(page))
        .toMatchObject({
          floorId: target.floorId,
          selected: [target.panelId],
          open: { containerId: target.panelId, childId: target.id },
        });
      await expect.poll(() => ringCount(page)).toBe(target.ringed);
      await check('result picked');
    });
  });

  test('B2 finds the grid location on a floor with a grid and zooms to it', async ({ page }) => {
    await openSynthetic(page, 'medium');
    await addGrid(page);
    const before = await editorState(page);

    await openSearch(page);
    await page.getByRole('searchbox', { name: 'Sökord' }).fill('b2');
    const group = page.getByRole('region', { name: 'Rutor' });
    const cell = group.getByRole('button', { name: /^B2/ });
    await expect(cell).toBeVisible();
    await cell.tap();
    await expect(page.getByTestId('search-sheet')).toHaveCount(0);
    await expect.poll(async () => (await editorState(page)).scale).toBeGreaterThan(before.scale);
  });
});

test('/ opens the search sheet and Escape closes it', async ({ page }) => {
  await openSynthetic(page, 'medium');
  await page.keyboard.press('/');
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Sökord' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-sheet')).toHaveCount(0);
});
