import { expect, type Page } from '@playwright/test';
import { worldToPage } from './app-modules';
import { signIn } from './auth';

/** Opens a synthetic project in the editor and returns the plan-to-page conversion of its first view. */
export async function openSynthetic(page: Page, size: 'small' | 'medium' | 'large', query = '') {
  await page.goto(`/dev/synthetic/${size}${query}`);
  await expect(page.getByTestId('floor-editor-canvas').locator('canvas').first()).toBeVisible();
  return worldToPage(page);
}

/** Signs in as a new user, creates a project and opens its first floor in the editor. */
export async function openNewProjectEditor(page: Page, user: { email: string; project: string }) {
  await signIn(page, user.email);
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
