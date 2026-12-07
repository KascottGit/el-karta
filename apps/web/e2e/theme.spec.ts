import { expect, test, type Locator, type Page } from '@playwright/test';
import { canvasColorsFor } from '../src/ui/theme/tokens';
import { view3dBuilds } from './view3d';

const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

const background = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);

/** The element painted behind the transparent Konva stage. */
const canvas2d = (page: Page) => page.getByTestId('floor-editor-canvas').locator('..');
const canvas3d = (page: Page) => page.getByTestId('view3d-canvas');

const MATERIALS = '/src/features/view3d/materials.ts';

interface KonvaNode {
  name(): string;
  fill(): string;
  stroke(): string;
}

/** The distinct wall fills and room outlines on the Konva stage. */
const stageColours = (page: Page) =>
  page.evaluate(() => {
    const konva = (
      window as unknown as {
        Konva: { stages: { find(f: (n: KonvaNode) => boolean): KonvaNode[] }[] };
      }
    ).Konva;
    const stage = konva.stages[0]!;
    const of = (collection: string) =>
      stage.find((n) => n.name().split(' ').includes(`selectable:${collection}`));
    return {
      walls: [...new Set(of('walls').map((n) => n.fill()))],
      rooms: [...new Set(of('rooms').map((n) => n.stroke()))],
    };
  });

/** The colour of the shared 3D wall material. */
const wallMaterial = (page: Page) =>
  page.evaluate(async (url) => {
    const { materials } = (await import(/* @vite-ignore */ url)) as {
      materials: () => { wall: { color: { getHexString(): string } } };
    };
    return `#${materials().wall.color.getHexString()}`;
  }, MATERIALS);

/** Two animation frames, so Konva and three.js have drawn what changed. */
const frames = (page: Page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );

for (const device of [
  {
    name: 'on a phone',
    use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    views: ['2d', '3d'],
  },
  { name: 'on a laptop', use: { viewport: { width: 1280, height: 800 } }, views: ['split'] },
] as const) {
  test.describe(device.name, () => {
    test.use(device.use);
    const press = (l: Locator) => (device.use.viewport.width < 768 ? l.tap() : l.click());

    const chooseTheme = async (page: Page, name: 'Mörkt' | 'Ljust') => {
      await press(page.getByTestId('editor-top-bar').getByRole('button', { name: 'Meny' }));
      await press(page.getByRole('menuitemradio', { name }));
      await expect(page.getByRole('menu')).toHaveCount(0);
    };

    for (const view of device.views) {
      test(`switches the ${view} view to dark and back without rebuilding 3D`, async ({
        page,
      }, testInfo) => {
        const has2d = view !== '3d';
        const has3d = view !== '2d';
        await page.goto(`/dev/synthetic/small?view=${view}`);
        if (has2d) {
          await expect(
            page.getByTestId('floor-editor-canvas').locator('canvas').first(),
          ).toBeVisible();
        }
        const builds = async () => {
          if (!has3d) return {};
          await expect
            .poll(async () => Object.keys(await view3dBuilds(page)).length)
            .toBeGreaterThan(0);
          return view3dBuilds(page);
        };
        const before = await builds();

        const expectTheme = async (theme: 'light' | 'dark') => {
          const c = canvasColorsFor(theme);
          if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
          else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
          if (has2d) {
            expect(await background(canvas2d(page))).toBe(rgb(c.canvas.background));
            // Every unselected wall and every room without issues: the small project has none.
            await expect
              .poll(() => stageColours(page))
              .toEqual({ walls: [c.wall.fill], rooms: [c.area.roomStroke] });
          }
          if (has3d) {
            expect(await background(canvas3d(page))).toBe(rgb(c.scene.background));
            await expect.poll(() => wallMaterial(page)).toBe(c.scene.wall);
          }
          await frames(page);
          await page.screenshot({ path: testInfo.outputPath(`editor-${view}-${theme}.png`) });
        };

        await expectTheme('light');
        await chooseTheme(page, 'Mörkt');
        await expectTheme('dark');
        expect(await builds()).toEqual(before);
        await chooseTheme(page, 'Ljust');
        await expectTheme('light');
        expect(await builds()).toEqual(before);
      });
    }
  });
}
