import { expect, test, type Locator, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, readSelection } from './app-modules';
import { openSynthetic, runAction, switchFloor } from './editor';
import { expectStableViewport } from './layout';
import { nameSelected, pickSource, placePower, readFloor, tapDevice } from './power';

const ISSUES = '/src/features/floorplan/validation/project-issues.ts';

interface PowerState {
  powerIssues: string[];
  crossFloor: { kind: string; from: string; to: string }[];
}

/** The `power.*` issues of the whole project, and the connections stored on the project. */
const readPowerState = (page: Page) =>
  page.evaluate(
    async ([modelUrl, issuesUrl]) => {
      interface Dev {
        label: string;
        ports: { id: string }[];
      }
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<string, { data: { devices: Record<string, Dev> } }>;
              project: {
                data: {
                  crossFloorConnections: Record<
                    string,
                    { kind: string; fromPortId: string; toPortId: string }
                  >;
                };
              };
            };
          };
        };
      };
      const { projectIssuesByFloor } = (await import(/* @vite-ignore */ issuesUrl)) as {
        projectIssuesByFloor: (model: unknown) => Map<string, { code: string; ids: string[] }[]>;
      };
      const { model } = modelStore.getState();
      const owner = new Map<string, string>();
      for (const floor of Object.values(model.floors)) {
        for (const d of Object.values(floor.data.devices)) {
          for (const p of d.ports) owner.set(p.id, d.label);
        }
      }
      return {
        powerIssues: [...projectIssuesByFloor(model).values()]
          .flat()
          .filter((i) => i.code.startsWith('power.'))
          .map((i) => `${i.code} ${i.ids.join(',')}`),
        crossFloor: Object.values(model.project.data.crossFloorConnections).map((c) => ({
          kind: c.kind,
          from: owner.get(c.fromPortId) ?? '',
          to: owner.get(c.toPortId) ?? '',
        })),
      };
    },
    [MODEL_STORE, ISSUES] as const,
  ) as Promise<PowerState>;

const sheet = (page: Page) => page.getByRole('region', { name: 'Egenskaper' });
const breakerList = (page: Page) => page.getByRole('region', { name: 'Säkringar', exact: true });

async function addBreakers(page: Page, count: number) {
  const list = breakerList(page);
  const used = list.getByRole('listitem').filter({ hasNotText: 'Ledig' });
  for (let i = 0; i < count; i++) {
    const before = await used.count();
    await list.getByRole('button', { name: 'Säkring', exact: true }).tap();
    await expect(used).toHaveCount(before + 1);
  }
}

/** Places a load, names it and gives it its group. */
async function placeLoad(page: Page, type: string, name: string, panel: string, slot: number) {
  const device = await placePower(page, type);
  await nameSelected(page, name);
  await pickSource(page, 'Grupp', panel, slot);
  await expect.poll(async () => (await readFloor(page)).devices[device.id]?.label).toBe(name);
  return device;
}

const indent = (row: Locator) =>
  row
    .locator('span')
    .first()
    .boundingBox()
    .then((box) => box!.x);

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('model a small villa: main panel, sub-panel on another floor, three circuits, two switches', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    await switchFloor(page, 'Plan 1');
    expect((await readPowerState(page)).powerIssues).toEqual([]);

    await expectStableViewport(page, async (check) => {
      await placePower(page, 'Huvudcentral');
      await nameSelected(page, 'HC');
      await addBreakers(page, 3);
      await check('main panel with breakers');

      await placeLoad(page, 'Vägguttag', 'Uttag A', 'HC', 1);
      await placeLoad(page, 'Vägguttag', 'Uttag B', 'HC', 1);
      const lights = [
        await placeLoad(page, 'Vägglampa', 'Lampa A', 'HC', 3),
        await placeLoad(page, 'Vägglampa', 'Lampa B', 'HC', 3),
      ];
      const switches = [
        await placeLoad(page, 'Strömbrytare', 'Brytare A', 'HC', 3),
        await placeLoad(page, 'Strömbrytare', 'Brytare B', 'HC', 3),
      ];
      await check('loads grouped');

      await switchFloor(page, 'Plan 2');
      await placePower(page, 'Undercentral');
      await nameSelected(page, 'UC');
      await addBreakers(page, 1);
      await pickSource(page, 'Matas från', 'HC', 2);
      await expect
        .poll(async () => (await readPowerState(page)).crossFloor.filter((c) => c.to === 'UC'))
        .toEqual([{ kind: 'feeder', from: 'HC-F2', to: 'UC' }]);
      await placeLoad(page, 'Vägguttag', 'Uttag C', 'UC', 1);
      await check('sub-panel fed across floors');

      await switchFloor(page, 'Plan 1');
      for (const [i, sw] of switches.entries()) {
        const light = lights[i]!;
        await tapDevice(page, sw.id);
        await expect
          .poll(() => readSelection(page))
          .toEqual([{ collection: 'devices', id: sw.id }]);
        await sheet(page).getByRole('button', { name: 'Välj lampor' }).tap();
        const tool = page.getByRole('region', { name: 'Välj lampor', exact: true });
        await expect(tool).toBeVisible();
        await tapDevice(page, light.id);
        await expect(tool).toContainText('1 lampa');
        await tool.getByRole('button', { name: 'Klar' }).tap();
        await expect
          .poll(() => readSelection(page))
          .toEqual([{ collection: 'devices', id: sw.id }]);
        await expect(sheet(page).getByRole('region', { name: 'Styr', exact: true })).toContainText(
          i === 0 ? 'Lampa A' : 'Lampa B',
        );
      }
      await check('switches wired');

      expect((await readPowerState(page)).powerIssues).toEqual([]);

      await runAction(page, 'Centraler');
      const tree = page.getByRole('region', { name: 'Centraler', exact: true });
      const hc = tree.getByRole('button', { name: /^HC\b/ });
      const uc = tree.getByRole('button', { name: /^UC\b/ });
      await expect(uc).toContainText('Plan 2');
      await expect(uc).toContainText('Matas från HC-F2');
      await expect(tree.getByRole('region', { name: 'Utan matning' })).toHaveCount(0);
      expect(await indent(uc)).toBeGreaterThan(await indent(hc));
      await check('tree');
    });
  });

  test('the medium office: the tree, UC1 with breakers and feeder, a light with group and switch', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    // UC1 is on Plan 1; a tree row on the open floor selects nothing (see the report), so start elsewhere.
    await switchFloor(page, 'Plan 2');
    await expectStableViewport(page, async (check) => {
      await runAction(page, 'Centraler');
      const tree = page.getByRole('region', { name: 'Centraler', exact: true });
      const main = tree.getByRole('button', { name: /^C\b/ });
      await expect(main).toBeVisible();
      for (const label of ['UC1', 'UC2', 'UC3', 'UC4']) {
        const row = tree.getByRole('button', { name: new RegExp(`^${label}\\b`) });
        await expect(row).toBeVisible();
        expect(await indent(row)).toBeGreaterThan(await indent(main));
      }
      await tree.getByRole('button', { name: /^UC1\b/ }).tap();
      await check('UC1 selected');

      await expect(breakerList(page)).toBeVisible();
      await expect(sheet(page).getByLabel('Matas från')).toContainText(/F\d+/);
      await expect(sheet(page).getByLabel('Matas från')).not.toHaveValue('');

      const light = Object.values((await readFloor(page)).devices).find(
        (d) => d.type === 'ceiling_light',
      );
      if (!light) throw new Error('no ceiling light on the floor');
      await page.evaluate(
        async ([url, id]) => {
          const { editorStore } = (await import(/* @vite-ignore */ url)) as {
            editorStore: { setState(s: { selection: { collection: string; id: string }[] }): void };
          };
          editorStore.setState({ selection: [{ collection: 'devices', id }] });
        },
        [EDITOR_STORE, light.id] as const,
      );
      await expect(sheet(page).getByLabel('Grupp', { exact: true })).toBeVisible();
      await expect(sheet(page).getByRole('region', { name: 'Styrs av' })).toBeVisible();
      await check('light panel');
    });
  });
});
