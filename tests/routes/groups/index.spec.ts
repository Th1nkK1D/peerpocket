import { expect, test } from '@playwright/test';

import {
	buildFullGroupSeed,
	createUserFromLanding,
	expectOnExpenses,
	gotoSeededRoute,
	mockScan,
	offerInstallPrompt,
	openSpeedDialAction,
	tripGroup,
} from '../../mocks/playwright';

test('shows the empty state and speed dial actions', async ({ page }) => {
	await createUserFromLanding(page);

	await expect(page.getByText('No active group yet')).toBeVisible();

	await openSpeedDialAction(page, 'Create');
	await expect(page).toHaveURL(/\/groups\/create$/);

	await page.goto('/groups');
	await openSpeedDialAction(page, 'Join');
	await expect(page).toHaveURL(/\/groups\/scan$/);
});

test('offers to install from the menu after the landing nudge is gone', async ({
	page,
}) => {
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());
	const isPrevented = await offerInstallPrompt(page);
	expect(isPrevented).toBe(true);

	await page.getByRole('button', { name: 'Menu' }).click();
	await page.getByRole('menuitem', { name: 'Install app' }).click();

	await expect
		.poll(() => page.evaluate(() => window.__INSTALL_PROMPTS__))
		.toBe(1);
	await expect(
		page.getByRole('menuitem', { name: 'Install app', includeHidden: true }),
	).toHaveCount(0);
});

test('opens groups from the list', async ({ page }) => {
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());

	await page.getByRole('heading', { name: tripGroup.name }).click();
	await expect(page).toHaveURL(
		new RegExp(`/groups/${tripGroup.id}[?&]tab=expenses`),
	);
});

test('removes groups from the list', async ({ page }) => {
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());

	await page.getByRole('button', { name: 'Group options' }).click();
	await page.getByRole('menuitem', { name: 'Remove' }).click();
	await expect(page.getByRole('dialog')).toContainText(
		`Remove ${tripGroup.name}?`,
	);
	await page.getByRole('button', { name: 'Remove' }).click();

	await expect(page.getByText('No active group yet')).toBeVisible();
});

test('starts empty when rejoining a removed group', async ({ page }) => {
	await mockScan(page, {});
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());

	await page.getByRole('heading', { name: tripGroup.name }).click();
	await expect(page.getByText('Dinner')).toBeVisible();
	await page.goBack();
	await page.getByRole('button', { name: 'Group options' }).click();
	await page.getByRole('menuitem', { name: 'Remove' }).click();
	await page.getByRole('button', { name: 'Remove' }).click();
	await expect(page.getByText('No active group yet')).toBeVisible();

	await openSpeedDialAction(page, 'Join');
	await page.evaluate(
		({ id, name }) =>
			navigator.clipboard.writeText(
				`${window.location.origin}/groups/join#id=${id}&name=${name}`,
			),
		tripGroup,
	);
	await page.getByRole('button', { name: 'Paste invite link' }).click();
	await page.getByRole('button', { name: 'Join the group' }).click();
	await expect(page.getByText("You're offline")).toBeVisible();
	await page.getByRole('button', { name: 'Skip for now' }).click();

	await expectOnExpenses(page);
	await expect(page.getByText('No expenses yet')).toBeVisible();
});

test('archives a group', async ({ page }) => {
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());

	await page.getByRole('button', { name: 'Group options' }).click();
	await page.getByRole('menuitem', { name: 'Archive' }).click();

	await expect(page.getByText('No active group yet')).toBeVisible();

	await page.getByLabel('Filter groups').click();
	await page.getByRole('menuitem', { name: 'Archived' }).click();

	await expect(
		page.getByRole('heading', { name: tripGroup.name }),
	).toBeVisible();
});

test('unarchives a group', async ({ page }) => {
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());

	await page.getByRole('button', { name: 'Group options' }).click();
	await page.getByRole('menuitem', { name: 'Archive' }).click();

	await page.getByLabel('Filter groups').click();
	await page.getByRole('menuitem', { name: 'Archived' }).click();

	await page.getByRole('button', { name: 'Group options' }).click();
	await page.getByRole('menuitem', { name: 'Unarchive' }).click();

	await expect(page.getByText('No archived groups')).toBeVisible();

	await page.getByLabel('Filter groups').click();
	await page.getByRole('menuitem', { name: 'Active' }).click();

	await expect(
		page.getByRole('heading', { name: tripGroup.name }),
	).toBeVisible();
});

test('destroys local data from the menu', async ({ page }) => {
	await gotoSeededRoute(page, '/groups', buildFullGroupSeed());

	await page.getByRole('button', { name: 'Menu' }).click();
	await page.getByText('Log out').click();
	await expect(page.getByRole('dialog')).toContainText('Log out?');
	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL(/\/get-started$/);
	await expect
		.poll(() =>
			page.evaluate(() => ({
				activeUserStoreId: localStorage.getItem('ACTIVE_USER_STORE_ID'),
				storageSize: localStorage.length,
			})),
		)
		.toEqual({
			activeUserStoreId: null,
			storageSize: 0,
		});
});
