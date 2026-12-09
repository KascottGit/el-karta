import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { signIn } from './auth';

const phone = (browser: Browser) =>
  browser
    .newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    .then((context) => context.newPage());

async function createProject(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nytt projekt' }).tap();
  await page.getByLabel('Namn').fill(name);
  await page.getByRole('button', { name: 'Skapa projekt' }).tap();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function share(page: Page, email: string) {
  await page.getByRole('button', { name: 'Dela projektet' }).tap();
  await page.getByLabel('E-post till den du vill dela med').fill(email);
  await page.getByRole('button', { name: 'Dela', exact: true }).tap();
  await expect(page.getByRole('status').filter({ hasText: 'Projektet är delat.' })).toBeVisible();
  await page.keyboard.press('Escape');
}

const openMenu = (page: Page, name: string) =>
  page.getByRole('button', { name: `Åtgärder för ${name}` }).tap();

const projectLink = (page: Page, name: string) =>
  page.getByRole('main').getByRole('link', { name: new RegExp(name) });

test('an owner deletes projects on a phone, and a member can only leave', async ({ browser }) => {
  const run = randomUUID().slice(0, 8);
  const memberEmail = `member-${run}@test.local`;
  const fromList = `Radera lista ${run}`;
  const fromPage = `Radera sida ${run}`;
  const toLeave = `Lämna ${run}`;

  const owner = await phone(browser);
  const member = await phone(browser);
  await signIn(owner, `owner-${run}@test.local`);
  await signIn(member, memberEmail);

  await createProject(owner, fromList);
  await createProject(owner, fromPage);
  await share(owner, memberEmail);
  await createProject(owner, toLeave);
  await share(owner, memberEmail);

  // From the list's menu.
  await owner.goto('/');
  await openMenu(owner, fromList);
  await owner.getByRole('menuitem', { name: 'Ta bort projekt' }).tap();
  const sheet = owner.getByTestId('remove-project-sheet');
  await expect(sheet.getByRole('heading', { name: `Ta bort ${fromList}?` })).toBeVisible();
  await expect(sheet.getByText('Det går inte att ångra.')).toBeVisible();
  await expect(sheet.getByText('förlorar den')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Avbryt' }).tap();
  await expect(sheet).toBeHidden();
  await expect(projectLink(owner, fromList)).toBeVisible();

  await openMenu(owner, fromList);
  await owner.getByRole('menuitem', { name: 'Ta bort projekt' }).tap();
  await sheet.getByRole('button', { name: 'Ta bort projektet' }).tap();
  await expect(sheet).toBeHidden();
  await expect(projectLink(owner, fromList)).toHaveCount(0);
  await expect(projectLink(owner, fromPage)).toBeVisible();

  // The member sees what is shared with them and may only leave it.
  await member.reload();
  await expect(projectLink(member, fromPage)).toBeVisible();
  await openMenu(member, toLeave);
  await expect(member.getByRole('menuitem', { name: 'Lämna projekt' })).toBeVisible();
  await expect(member.getByRole('menuitem', { name: 'Ta bort projekt' })).toHaveCount(0);
  await member.getByRole('menuitem', { name: 'Lämna projekt' }).tap();
  const leaveSheet = member.getByTestId('remove-project-sheet');
  await expect(leaveSheet.getByRole('heading', { name: `Lämna ${toLeave}?` })).toBeVisible();
  await leaveSheet.getByRole('button', { name: 'Lämna projektet' }).tap();
  await expect(projectLink(member, toLeave)).toHaveCount(0);
  await expect(projectLink(member, fromPage)).toBeVisible();

  // From the project page, warned that the member loses access.
  await projectLink(owner, fromPage).tap();
  await expect(owner.getByRole('heading', { name: fromPage })).toBeVisible();
  await openMenu(owner, fromPage);
  await owner.getByRole('menuitem', { name: 'Ta bort projekt' }).tap();
  await expect(sheet.getByText('1 person till har tillgång och förlorar den.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Ta bort projektet' }).tap();
  await expect(owner).toHaveURL(/\/$/);
  await expect(owner.getByRole('heading', { name: 'Projekt', exact: true })).toBeVisible();
  await expect(projectLink(owner, fromPage)).toHaveCount(0);
  await expect(projectLink(owner, toLeave)).toBeVisible();

  await member.reload();
  await expect(member.getByText('Inga projekt ännu.')).toBeVisible();
});
