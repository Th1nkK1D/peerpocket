import { expect, test } from '@playwright/test';

import {
	baseUser,
	bob,
	buildFullGroupSeed,
	expectOnExpenses,
	fillSampleExpense,
	gotoSeededRoute,
	injectOfflineExpense,
	now,
	readGroupStoreTables,
	splitEqually,
	tripGroup,
} from '../../mocks/playwright';

test('redirects back to groups for unknown group ids', async ({ page }) => {
	await gotoSeededRoute(page, '/groups/expense?groupId=missing', {
		user: baseUser,
	});

	await expect(page).toHaveURL(/\/groups$/);
});

test('adds a new expense split equally', async ({ page }) => {
	await gotoSeededRoute(page, `/groups/expense?groupId=${tripGroup.id}`, {
		user: baseUser,
		groups: [
			{
				...tripGroup,
				members: [
					{ id: 'hashed-bob', name: 'Bob' },
					{ id: baseUser.hashedId, name: baseUser.name },
				],
			},
		],
	});

	await page.getByRole('combobox', { name: 'Paid by' }).click();
	await expect(page.getByRole('option')).toHaveText(['Alice (you)', 'Bob']);
	await page.getByRole('option', { name: 'Alice' }).click();
	await fillSampleExpense(page, { notes: 'Lunch' });
	await expect(page.getByRole('row')).toHaveText([
		/^Total/,
		/^Alice \(you\)/,
		/^Bob/,
		/^Leftover/,
	]);
	await splitEqually(page);
	await page.getByRole('button', { name: 'Add' }).click();

	await expectOnExpenses(page);
	await expect(page.getByText('Lunch')).toBeVisible();
	await expect(page.getByText('45.00').first()).toBeVisible();
});

test('splits the leftover equally between selected members', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/expense?groupId=${tripGroup.id}`,
		buildFullGroupSeed(),
	);

	await page.getByLabel('Title').fill('Hotel');
	await page.getByLabel('Total').fill('200');
	await page.getByRole('button', { name: 'Next' }).click();

	const button = (name: string) => page.getByRole('button', { name });
	const checkbox = (name: string) => page.getByRole('checkbox', { name });
	const bob = page.getByRole('textbox', { name: 'Bob' });
	async function expectAmounts(amounts: string[]) {
		for (const [i, name] of ['Alice', 'Bob', 'Chloe'].entries()) {
			await expect(page.getByRole('textbox', { name })).toHaveValue(
				amounts[i]!,
			);
		}
	}

	const splitLeftover = button('Split leftover equally between…');
	await splitLeftover.click();
	await expect(checkbox('Select all')).toBeChecked();
	await expectAmounts(['66.67', '66.67', '66.66']);
	await checkbox('Chloe').uncheck();
	await expectAmounts(['100', '100', '0']);
	await button('Cancel').click();
	await expectAmounts(['0', '0', '0']);

	await bob.fill('250');
	await expect(splitLeftover).toBeDisabled();
	await bob.fill('49.99');
	await splitLeftover.click();
	await expect(checkbox('Bob')).toBeDisabled();
	await expect(checkbox('Bob')).not.toBeChecked();
	await expect(checkbox('Select all')).toBeChecked();
	await expectAmounts(['75.01', '49.99', '75']);
	await checkbox('Select all').uncheck();
	await expectAmounts(['0', '49.99', '0']);
	await expect(button('Apply')).toBeDisabled();
	await checkbox('Select all').check();
	await button('Apply').click();
	await expect(splitLeftover).toBeDisabled();
	await expect(button('Add')).toBeEnabled();

	await button('Reset').click();
	await expectAmounts(['0', '0', '0']);
	await splitLeftover.click();
	await checkbox('Chloe').uncheck();
	await button('Apply').click();
	await button('Add').click();

	await expectOnExpenses(page);
	const tables = await readGroupStoreTables(page, tripGroup.id);
	const [hotelId] = Object.entries(tables.expenses ?? {}).find(
		([, expense]) => expense.notes === 'Hotel',
	)!;
	expect(
		Object.values(tables.splits ?? {})
			.filter((split) => split.expenseId === hotelId)
			.map((split) => split.amount),
	).toEqual([100, 100]);
});

test('saves the picked currency and defaults the next expense to it', async ({
	page,
}) => {
	await gotoSeededRoute(page, `/groups/expense?groupId=${tripGroup.id}`, {
		user: baseUser,
		groups: [
			{
				...tripGroup,
				members: [{ id: baseUser.hashedId, name: baseUser.name }],
			},
		],
	});

	const currency = page.getByRole('combobox', { name: 'Currency' });
	await expect(currency).toHaveValue('฿ THB · Thai Baht');
	await currency.fill('JPY');
	await page.getByRole('option', { name: '¥ JPY · Japanese Yen' }).click();
	await expect(page.getByText('¥', { exact: true })).toBeVisible();
	await fillSampleExpense(page, { notes: 'Ramen' });
	await splitEqually(page);
	await page.getByRole('button', { name: 'Add' }).click();

	await expectOnExpenses(page);
	await expect(page.getByText('Total ¥90.00')).toBeVisible();
	const tables = await readGroupStoreTables(page, tripGroup.id);
	expect(Object.values(tables.expenses ?? {})[0]?.currency).toBe('JPY');

	await page.getByRole('link', { name: 'Add new expense' }).click();
	await expect(page.getByRole('combobox', { name: 'Currency' })).toHaveValue(
		'¥ JPY · Japanese Yen',
	);
});

test('requires a currency for new expenses', async ({ page }) => {
	await gotoSeededRoute(page, `/groups/expense?groupId=${tripGroup.id}`, {
		user: baseUser,
		groups: [
			{
				...tripGroup,
				members: [{ id: baseUser.hashedId, name: baseUser.name }],
			},
		],
	});

	await page.getByRole('combobox', { name: 'Currency' }).fill('');
	await fillSampleExpense(page);

	await expect(page.getByText('Select a currency')).toBeVisible();
	await expect(page.getByLabel('Title')).toBeVisible();
});

test('updates the total while typing', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/expense?groupId=${tripGroup.id}`,
		buildFullGroupSeed(),
	);

	const total = page.getByLabel('Total');
	const next = page.getByRole('button', { name: 'Next' });
	await total.click();
	await total.pressSequentially('1234.50');
	await expect(total).toHaveValue('1234.50');
	await expect(next).toBeEnabled();
	await total.fill('');
	await expect(next).toBeDisabled();
	await total.blur();
	await expect(total).toHaveValue('0');
});

test('keeps the currency of an edited expense without changing the default', async ({
	page,
}) => {
	const seed = buildFullGroupSeed();
	seed.groups![0]!.expenses![0]!.currency = 'USD';
	await gotoSeededRoute(
		page,
		`/groups/expense?groupId=${tripGroup.id}&expenseId=expense-dinner`,
		seed,
	);

	await expect(page.getByRole('combobox', { name: 'Currency' })).toHaveValue(
		'US$ USD · US Dollar',
	);
	await page.getByLabel('Title').fill('Team dinner');
	await page.getByRole('button', { name: 'Next' }).click();
	await page.getByRole('button', { name: 'Update' }).click();

	await expectOnExpenses(page);
	const tables = await readGroupStoreTables(page, tripGroup.id);
	expect(tables.expenses?.['expense-dinner']?.currency).toBe('USD');

	await page.getByRole('link', { name: 'Add new expense' }).click();
	await expect(page.getByRole('combobox', { name: 'Currency' })).toHaveValue(
		'฿ THB · Thai Baht',
	);
});

test('edits an existing expense', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/expense?groupId=${tripGroup.id}&expenseId=expense-dinner`,
		buildFullGroupSeed(),
	);

	await expect(page.getByLabel('Total')).toHaveValue('90');
	await expect(page.getByLabel('Title')).toHaveValue('Dinner');
	await page.getByLabel('Title').fill('Team dinner');
	await page.getByRole('button', { name: 'Next' }).click();
	await page.getByRole('button', { name: 'Update' }).click();

	await expectOnExpenses(page);
	await expect(page.getByText('Team dinner')).toBeVisible();
});

test('keeps an expense synced while hovering the add button', async ({
	browser,
}) => {
	const group = {
		...tripGroup,
		id: 'group-hover-sync',
		members: [
			{ id: baseUser.hashedId, name: baseUser.name, joinedAt: now },
			{ id: bob.id, name: bob.name, joinedAt: now },
		],
	};
	const context = await browser.newContext();
	const page = await context.newPage();
	const friendContext = await browser.newContext();
	const friendPage = await friendContext.newPage();
	await gotoSeededRoute(page, `/groups/${group.id}`, {
		enableRelay: true,
		user: baseUser,
		groups: [group],
	});
	await gotoSeededRoute(friendPage, `/groups/${group.id}`, {
		enableRelay: true,
		user: { ...bob, hashedId: bob.id },
		groups: [group],
	});
	await expect(page.getByText('1 other online')).toBeVisible();

	const addButton = page.getByRole('link', { name: 'Add new expense' });
	await addButton.hover();
	await injectOfflineExpense(
		friendPage,
		group.id,
		{
			id: 'expense-snack',
			amount: 20,
			category: 'Food',
			notes: 'Snack',
			paidOn: now,
			paidByMemberId: bob.id,
		},
		{
			id: 'split-snack',
			expenseId: 'expense-snack',
			memberId: bob.id,
			amount: 20,
		},
	);
	await expect(page.getByText('Snack')).toBeVisible();
	await friendContext.close();

	await addButton.click();
	await fillSampleExpense(page, { notes: 'Lunch' });
	await splitEqually(page);
	await page.getByRole('button', { name: 'Add' }).click();

	await expectOnExpenses(page, group.id);
	await expect(page.getByText('Lunch')).toBeVisible();
	await expect(page.getByText('Snack')).toBeVisible();

	await context.close();
});
