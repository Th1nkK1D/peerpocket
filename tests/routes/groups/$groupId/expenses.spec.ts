import { expect, test } from '@playwright/test';

import {
	baseUser,
	buildFullGroupSeed,
	gotoSeededRoute,
	tripGroup,
} from '../../../mocks/playwright';

test('shows the empty state for groups without expenses', async ({ page }) => {
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=expenses`, {
		user: baseUser,
		groups: [
			{
				...tripGroup,
				members: [{ id: baseUser.hashedId, name: baseUser.name }],
			},
		],
	});

	await expect(
		page.getByText(
			"No expenses yet. Add your first one whenever you're ready!",
		),
	).toBeVisible();
});

test('opens expense details', async ({ page }) => {
	const seed = buildFullGroupSeed();
	seed.groups![0]!.splits!.reverse();
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=expenses`, seed);

	await page.getByText('Dinner').click();
	await expect(page.getByRole('dialog')).toContainText('Paid by Alice');
	await expect(page.getByRole('dialog').getByRole('row')).toHaveText([
		/^Member/,
		/^Alice \(you\)/,
		/^Bob/,
		/^Chloe/,
		/^Total/,
	]);
	await expect(page.getByRole('button', { name: 'Delete' })).toBeVisible();
});

test('shows amounts with the expense currency symbol', async ({ page }) => {
	const seed = buildFullGroupSeed();
	seed.groups![0]!.expenses![0]!.currency = 'JPY';
	seed.groups![0]!.expenses![1]!.currency = 'MYR';
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=expenses`, seed);

	await expect(page.getByText('Total ¥90.00')).toBeVisible();
	await expect(page.getByText(/Total MYR\s30\.00/)).toBeVisible();

	await page.getByText('Dinner').click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('in Japanese Yen');
	await expect(dialog.getByRole('cell', { name: '¥90.00' })).toBeVisible();
});

test('shows a dash for expenses the current user has no part in', async ({
	page,
}) => {
	const seed = buildFullGroupSeed();
	const group = seed.groups![0]!;
	group.splits = group.splits!.filter(
		(split) => split.memberId !== baseUser.hashedId,
	);
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=expenses`, seed);

	await expect(page.getByRole('button', { name: 'Cab' })).toHaveText(
		/Cab-Total 30\.00$/,
	);
	await expect(page.getByRole('button', { name: 'Dinner' })).toHaveText(
		/Dinner0\.002 people owe youTotal 90\.00$/,
	);
});

test('navigates to edit expense', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=expenses`,
		buildFullGroupSeed(),
	);

	await page.getByText('Dinner').click();
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
	await page.getByRole('link', { name: 'Edit' }).click();

	await expect(page).toHaveURL(
		new RegExp(
			`/groups/expense\\?groupId=${tripGroup.id}&expenseId=expense-dinner`,
		),
	);
});

test('deletes an expense', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=expenses`,
		buildFullGroupSeed(),
	);

	await page.getByText('Dinner').click();
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('dialog')).toContainText(
		'You are about to delete',
	);
	await page.getByRole('button', { name: 'Yes, delete it' }).click();

	await expect(page.getByText('Dinner')).toHaveCount(0);
});

test('group expenses by date (default) with friendly day names', async ({
	page,
}) => {
	const seed = buildFullGroupSeed();
	const [dinner, cab] = seed.groups![0]!.expenses!;
	dinner!.paidOn = Date.now();
	cab!.paidOn = Date.now() - 86400000;
	seed.groups![0]!.expenses!.push({
		...cab!,
		id: 'expense-old',
		notes: 'Old taxi',
		paidOn: new Date('2024-03-21T12:00:00').getTime(),
	});
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=expenses`, seed);

	await expect(page.locator('.MuiListSubheader-root')).toHaveText([
		'today',
		'yesterday',
		'Thu, 21 Mar 2024',
	]);
});

test('group expenses by category', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=expenses`,
		buildFullGroupSeed(),
	);

	await page.getByRole('button', { name: 'Group expenses by' }).first().click();
	await page.getByRole('menuitem', { name: 'By category' }).click();

	await expect(page.getByText('Dinner')).toBeVisible();
	await expect(page.getByText('Cab')).toBeVisible();

	await page.getByRole('button', { name: 'Group expenses by' }).first().click();
	await expect(page.getByRole('menuitem', { name: 'By category' })).toHaveClass(
		/Mui-selected/,
	);
});
