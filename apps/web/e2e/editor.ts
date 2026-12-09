import { expect, type Locator, type Page } from '@playwright/test';
import { EXTENSION, EXTENSIONS, I18N, readEditor, worldToPage } from './app-modules';
import { signIn } from './auth';
import { fingerHold } from './input';

/** Opens a synthetic project in the editor and returns the plan-to-page conversion of its first view. */
export async function openSynthetic(page: Page, size: 'small' | 'medium' | 'large', query = '') {
  await page.goto(`/dev/synthetic/${size}${query}`);
  await expect(page.getByTestId('floor-editor-canvas').locator('canvas').first()).toBeVisible();
  return worldToPage(page);
}

/** Signs in as a new user, creates a project and opens its first floor in the editor. */
export async function openNewProjectEditor(page: Page, user: { email: string; project: string }) {
  await signIn(page, user.email);
  await page.getByRole('button', { name: 'Nytt projekt' }).click();
  await page.getByLabel('Namn').fill(user.project);
  await page.getByRole('button', { name: 'Skapa projekt' }).click();
  await page.getByRole('link', { name: /Plan 1/ }).click();
  await expect(page.getByTestId('floor-editor-canvas').locator('canvas').first()).toBeVisible();
}

/** The 2D / 3D / side-by-side choice in the editor's top bar. */
export const viewModeItem = (page: Page, name: '2D' | '3D' | '2D + 3D') =>
  page.getByRole('radio', { name, exact: true });

/** The open floor's name in the editor's top bar, which opens the floor list when there are several. */
export const floorSwitcher = (page: Page) =>
  page.getByTestId('editor-top-bar').getByRole('heading').getByRole('button');

/** Opens another floor from the editor's top bar. */
export async function switchFloor(page: Page, name: string) {
  await floorSwitcher(page).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
}

/** Below `md` the editor has the phone layout: the bottom toolbar and the sheet. */
export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

const press = (page: Page, target: Locator) => (isPhone(page) ? target.tap() : target.click());

/** The editor's toolbar: above the canvas on a desktop, below it on a phone. */
export const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Verktyg' });

export interface RegisteredTool {
  id: string;
  /** The tool's Swedish label. */
  name: string;
  group: string;
  /** The Swedish label of the tool's group: the phone toolbar button's name. */
  groupName: string;
  /** The group has its own button in the phone's bottom toolbar; else its tools are under "Mer". */
  bar: boolean;
}

/** Every tool the editor shows in its toolbar, in toolbar order, read from the app itself. */
export const registeredTools = (page: Page): Promise<RegisteredTool[]> =>
  page.evaluate(
    async ([extensionsUrl, extensionUrl, i18nUrl]) => {
      type Tool = { id: string; label: string; group: string; hidden?: true };
      const { extensions } = (await import(/* @vite-ignore */ extensionsUrl)) as {
        extensions: unknown[];
      };
      const { resolveExtensions, TOOL_GROUPS } = (await import(
        /* @vite-ignore */ extensionUrl
      )) as {
        resolveExtensions: (e: unknown[]) => { tools: Tool[] };
        TOOL_GROUPS: { id: string; bar: boolean }[];
      };
      const { default: i18n } = (await import(/* @vite-ignore */ i18nUrl)) as {
        default: { t(key: string): string };
      };
      return resolveExtensions(extensions)
        .tools.filter((tool) => !tool.hidden)
        .map((tool) => ({
          id: tool.id,
          name: i18n.t(tool.label),
          group: tool.group,
          groupName: i18n.t(`canvas.toolGroups.${tool.group}`),
          bar: TOOL_GROUPS.find((g) => g.id === tool.group)?.bar ?? false,
        }));
    },
    [EXTENSIONS, EXTENSION, I18N] as const,
  );

/** Holds a finger on `target` until its long press fires. */
export async function longPress(page: Page, target: Locator) {
  const box = (await target.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await fingerHold(cdp, at);
  await cdp.detach();
}

/**
 * Activates a tool by its label and returns how many taps and long presses that took. On a desktop
 * that is its toolbar button. On a phone it is the group's button when that shows the tool, else
 * the tool in the group's list (a long press on the group's button) or under "Mer".
 */
export async function selectTool(page: Page, name: string): Promise<number> {
  let gestures = 0;
  const tap = async (target: Locator) => {
    gestures++;
    await target.tap();
  };
  if (!isPhone(page)) {
    await toolbar(page).getByRole('button', { name, exact: true }).click();
    return 1;
  }
  const tool = (await registeredTools(page)).find((t) => t.name === name);
  if (!tool) throw new Error(`No tool named "${name}"`);
  if (tool.bar) {
    const button = toolbar(page).getByRole('button', { name: tool.groupName, exact: true });
    if ((await button.getAttribute('data-tool')) === tool.id) {
      if ((await readEditor(page)).tool !== tool.id) await tap(button);
      return gestures;
    }
    gestures++;
    await longPress(page, button);
  } else {
    await tap(toolbar(page).getByRole('button', { name: 'Mer', exact: true }));
  }
  await tap(page.getByRole('menuitemradio', { name, exact: true }));
  await expect.poll(async () => (await readEditor(page)).tool).toBe(tool.id);
  return gestures;
}

/** Opens "Mer" and returns an action's entry (every action but undo, redo and zoom to fit). */
export async function actionItem(page: Page, name: string) {
  await press(page, toolbar(page).getByRole('button', { name: 'Mer', exact: true }));
  return page.getByRole('menuitem', { name, exact: true });
}

/** Runs an action from the "Mer" menu. */
export async function runAction(page: Page, name: string) {
  await press(page, await actionItem(page, name));
}
