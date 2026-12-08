import { expect, test, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, readSelection, worldToPage, type Pt } from './app-modules';
import { deviceAt } from './devices-fixtures';
import { openSynthetic, switchFloor } from './editor';
import { expectStableViewport } from './layout';
import { readFloor, type PowerDevice } from './power';

const CONNECT_STORE = '/src/features/power/connect-store.ts';

/** Centres the view on a plan point in the upper half of the canvas, clear of the sheet. */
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

interface Snapshot {
  floor: Awaited<ReturnType<typeof readFloor>>;
  marks: { device: PowerDevice; at: Pt }[];
}

async function snapshot(page: Page): Promise<Snapshot> {
  const floor = await readFloor(page);
  const marks = Object.values(floor.devices).flatMap((device) => {
    const at = deviceAt(floor.walls, device);
    return at ? [{ device, at }] : [];
  });
  return { floor, marks };
}

/** Devices of a type whose marker has no other within 0.5 m, so a fingertip finds only it. */
const lonely = ({ marks }: Snapshot, type: string) =>
  marks.filter(
    (m) =>
      m.device.type === type &&
      marks.every((o) => o === m || Math.hypot(o.at.x - m.at.x, o.at.y - m.at.y) > 0.5),
  );

/** Brings a device into view and taps its marker. */
async function tapDevice(page: Page, snap: Snapshot, id: string) {
  const mark = snap.marks.find((m) => m.device.id === id);
  if (!mark) throw new Error(`no marker for ${id}`);
  await viewAt(page, mark.at);
  const p = (await worldToPage(page))(mark.at);
  await page.touchscreen.tap(p.x, p.y);
}

/** The device at the other end of each `circuit`/`feeder` into the device, from every floor. */
const sourcesOf = (page: Page, id: string) =>
  page.evaluate(
    async ([url, deviceId]) => {
      interface Doc {
        connections: Record<string, { kind: string; fromPortId: string; toPortId: string }>;
      }
      const { modelStore } = (await import(/* @vite-ignore */ url)) as {
        modelStore: {
          getState(): {
            model: {
              project: { data: { crossFloorConnections: Doc['connections'] } };
              floors: Record<
                string,
                {
                  data: Doc & {
                    devices: Record<string, { id: string; ports: { id: string; kind: string }[] }>;
                  };
                }
              >;
            };
          };
        };
      };
      const { model } = modelStore.getState();
      const owner = new Map<string, string>();
      const ins = new Set<string>();
      for (const floor of Object.values(model.floors)) {
        for (const d of Object.values(floor.data.devices)) {
          for (const port of d.ports) {
            owner.set(port.id, d.id);
            if (d.id === deviceId && port.kind === 'power-in') ins.add(port.id);
          }
        }
      }
      const links: { source: string; kind: string; crossFloor: boolean }[] = [];
      const add = (doc: Doc['connections'], crossFloor: boolean) => {
        for (const c of Object.values(doc)) {
          if (ins.has(c.toPortId) && (c.kind === 'circuit' || c.kind === 'feeder')) {
            links.push({ source: owner.get(c.fromPortId) ?? '', kind: c.kind, crossFloor });
          }
        }
      };
      for (const floor of Object.values(model.floors)) add(floor.data.connections, false);
      add(model.project.data.crossFloorConnections, true);
      return links;
    },
    [MODEL_STORE, id] as const,
  );

const readRefusal = (page: Page) =>
  page.evaluate(async (url) => {
    const { connectStore } = (await import(/* @vite-ignore */ url)) as {
      connectStore: { getState(): { refusal: string | null } };
    };
    return connectStore.getState().refusal;
  }, CONNECT_STORE);

const breakerRegion = (page: Page) =>
  page
    .getByRole('region')
    .filter({ has: page.getByLabel('Plats') })
    .last();

/** Taps the panel on the plan and opens one of its breakers. */
async function openBreakerOf(page: Page, snap: Snapshot, panelId: string, slot: number) {
  await tapDevice(page, snap, panelId);
  const list = page.getByRole('region', { name: 'Säkringar', exact: true });
  await list.getByRole('button', { name: new RegExp(`^F${String(slot)} `) }).tap();
  await expect(breakerRegion(page)).toBeVisible();
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('wire two outlets and a light to a breaker with the tool, then the light to a switch', async ({
    page,
  }) => {
    await openSynthetic(page, 'small');
    const snap = await snapshot(page);
    const panel = snap.marks.find((m) => m.device.type === 'main_panel')!.device;
    const [outletA, outletB] = lonely(snap, 'outlet').map((m) => m.device);
    const sw = lonely(snap, 'switch')[0]!.device;
    const lit = await switchStyr(page, sw.id);
    const light = lonely(snap, 'ceiling_light').find((m) => !lit.includes(m.device.id))!.device;
    if (!outletA || !outletB) throw new Error('two outlets expected');

    await expectStableViewport(page, async (check) => {
      await openBreakerOf(page, snap, panel.id, 20);
      const breakerId = (
        Object.values(snap.floor.devices) as (PowerDevice & {
          placement: { slot?: number; parentId?: string };
        })[]
      ).find((d) => d.placement.parentId === panel.id && d.placement.slot === 19)!.id;
      const matar = breakerRegion(page).getByRole('region', { name: 'Matar' });
      const already = new Set(
        (await Promise.all([outletA, outletB, light].map((d) => sourcesOf(page, d.id))))
          .flat()
          .filter((l) => l.source === breakerId),
      ).size;
      const initial = await matar.getByRole('listitem').count();
      await breakerRegion(page).getByRole('button', { name: 'Lägg till enheter' }).tap();
      const tool = page.getByRole('region', { name: 'Lägg till enheter', exact: true });
      await expect(tool).toBeVisible();
      await check('connect tool started');

      for (const device of [outletA, outletB, light]) {
        await tapDevice(page, snap, device.id);
        await expect
          .poll(async () => (await sourcesOf(page, device.id)).map((l) => l.source))
          .toEqual([breakerId]);
      }
      await check('three devices wired');

      // The panel cannot be fed from its own breaker: nothing changes, a notice says why.
      await tapDevice(page, snap, panel.id);
      await expect.poll(() => readRefusal(page)).toBe('mainPanel');
      expect(await sourcesOf(page, panel.id)).toEqual([]);

      // A second tap takes a device off again, and a third puts it back.
      await tapDevice(page, snap, outletB.id);
      await expect.poll(async () => (await sourcesOf(page, outletB.id)).length).toBe(0);
      await tapDevice(page, snap, outletB.id);
      await expect.poll(async () => (await sourcesOf(page, outletB.id)).length).toBe(1);

      await tool.getByRole('button', { name: 'Klar' }).tap();
      await expect
        .poll(() => readSelection(page))
        .toEqual([{ collection: 'devices', id: panel.id }]);
      await expect(matar.getByRole('listitem')).toHaveCount(initial - already + 3);
      await check('back at the breaker');

      // Undo takes the last tap back.
      await page.getByRole('button', { name: 'Ångra', exact: true }).tap();
      await expect.poll(async () => (await sourcesOf(page, outletB.id)).length).toBe(0);
      await page.getByRole('button', { name: 'Gör om', exact: true }).tap();
      await expect.poll(async () => (await sourcesOf(page, outletB.id)).length).toBe(1);

      // The switch: "Välj lampor", tap the light, Klar.
      await tapDevice(page, snap, sw.id);
      const switchPanel = page.getByRole('region', { name: 'Strömbrytare', exact: true });
      await switchPanel.getByRole('button', { name: 'Välj lampor' }).tap();
      const lights = page.getByRole('region', { name: 'Välj lampor', exact: true });
      await expect(lights).toBeVisible();
      await tapDevice(page, snap, outletA.id);
      await expect.poll(() => readRefusal(page)).toBe('noControlIn');
      const before = (await switchStyr(page, sw.id)).length;
      await tapDevice(page, snap, light.id);
      await expect.poll(async () => (await switchStyr(page, sw.id)).includes(light.id)).toBe(true);
      expect((await switchStyr(page, sw.id)).length).toBe(before + 1);
      await lights.getByRole('button', { name: 'Klar' }).tap();
      await expect.poll(() => readSelection(page)).toEqual([{ collection: 'devices', id: sw.id }]);
      await expect(switchPanel.getByRole('region', { name: 'Styr' })).toBeVisible();
      await check('light on the switch');

      // The light's own panel names its group and its switch.
      await tapDevice(page, snap, light.id);
      await expect(page.getByLabel('Grupp')).toHaveValue(breakerId);
      await expect(
        page.getByRole('region', { name: 'Styrs av' }).getByRole('listitem'),
      ).not.toHaveCount(0);
      await check('light panel');
    });
  });

  test('feed a sub-panel on Plan 2 from a breaker on Plan 1, across a floor switch', async ({
    page,
  }) => {
    await openSynthetic(page, 'medium');
    await switchFloor(page, 'Plan 1');
    const plan1 = await snapshot(page);
    const main = plan1.marks.find((m) => m.device.type === 'main_panel')!.device;

    await expectStableViewport(page, async (check) => {
      await openBreakerOf(page, plan1, main.id, 1);
      const breakerId = (
        Object.values(plan1.floor.devices) as (PowerDevice & {
          placement: { slot?: number; parentId?: string };
        })[]
      ).find((d) => d.placement.parentId === main.id && d.placement.slot === 0)!.id;
      await breakerRegion(page).getByRole('button', { name: 'Lägg till enheter' }).tap();
      await check('tool started');

      await switchFloor(page, 'Plan 2');
      const tool = page.getByRole('region', { name: 'Lägg till enheter', exact: true });
      await expect(tool).toBeVisible();
      const plan2 = await snapshot(page);
      const sub = plan2.marks.find((m) => m.device.type === 'sub_panel')!.device;
      await tapDevice(page, plan2, sub.id);
      await expect
        .poll(() => sourcesOf(page, sub.id))
        .toEqual([{ source: breakerId, kind: 'feeder', crossFloor: true }]);
      await check('fed across floors');

      await tool.getByRole('button', { name: 'Klar' }).tap();
      await expect(page.getByTestId('editor-top-bar')).toContainText('Plan 1');
      await expect
        .poll(() => readSelection(page))
        .toEqual([{ collection: 'devices', id: main.id }]);
      await expect(
        breakerRegion(page)
          .getByRole('region', { name: 'Matar' })
          .getByText(/Plan 2/),
      ).toBeVisible();
      await check('back on Plan 1');

      // The sub-panel's picker shows the breaker, and never its own breakers.
      await switchFloor(page, 'Plan 2');
      await tapDevice(page, plan2, sub.id);
      const picker = page.getByLabel('Matas från');
      await expect(picker).toHaveValue(breakerId);
      const own = Object.values(
        plan2.floor.devices as Record<
          string,
          PowerDevice & {
            placement: { parentId?: string };
          }
        >,
      )
        .filter((d) => d.placement.parentId === sub.id)
        .map((d) => d.id);
      const offered = await picker
        .locator('option')
        .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
      expect(own.length).toBeGreaterThan(0);
      expect(offered.filter((v) => own.includes(v))).toEqual([]);
      await picker.selectOption({ label: 'Ingen' });
      await expect.poll(() => sourcesOf(page, sub.id)).toEqual([]);
      await check('picker');
    });
  });
});

/** The lights a switch controls, by id. */
const switchStyr = (page: Page, switchId: string) =>
  page.evaluate(
    async ([url, id]) => {
      const { modelStore } = (await import(/* @vite-ignore */ url)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<
                string,
                {
                  data: {
                    devices: Record<string, { id: string; ports: { id: string; kind: string }[] }>;
                    connections: Record<
                      string,
                      { kind: string; fromPortId: string; toPortId: string }
                    >;
                  };
                }
              >;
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
      const { model } = modelStore.getState();
      const owner = new Map<string, string>();
      const outs = new Set<string>();
      for (const floor of Object.values(model.floors)) {
        for (const d of Object.values(floor.data.devices)) {
          for (const port of d.ports) {
            owner.set(port.id, d.id);
            if (d.id === id && port.kind === 'control-out') outs.add(port.id);
          }
        }
      }
      const all = [
        ...Object.values(model.floors).flatMap((f) => Object.values(f.data.connections)),
        ...Object.values(model.project.data.crossFloorConnections),
      ];
      return all
        .filter((c) => c.kind === 'control' && outs.has(c.fromPortId))
        .map((c) => owner.get(c.toPortId) ?? '');
    },
    [MODEL_STORE, switchId] as const,
  );
