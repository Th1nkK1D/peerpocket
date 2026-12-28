import { expect, type Page, test } from '@playwright/test';
import dayjs from 'dayjs';

import {
	baseUser,
	bob,
	buildFullGroupSeed,
	type E2ESeed,
	gotoSeededRoute,
	now,
	tripGroup,
} from '../../../mocks/playwright';

const balanceRow = (page: Page, name: string) =>
	page.locator('.MuiAccordionSummary-root').filter({ hasText: name });

const balanceSplits = (page: Page) =>
	page.getByRole('region').getByRole('listitem');

async function selectMember(page: Page, name: string) {
	await page.getByRole('combobox', { name: 'Summary for' }).click();
	await page.getByRole('option', { name }).click();
	await expect(
		page.getByRole('combobox', { name: 'Summary for' }),
	).toContainText(name);
}

test('shows group totals and who needs to pay whom for everyone', async ({
	page,
}) => {
	const seed = buildFullGroupSeed();
	const members = seed.groups![0]!.members!.reverse();
	members.find(({ id }) => id === bob.id)!.name = 'Aaron';
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=summary`, seed);

	await page.getByRole('combobox', { name: 'Summary for' }).click();
	await expect(page.getByRole('option')).toHaveText([
		'Everyone',
		'Aaron',
		'Alice (you)',
		'Chloe',
	]);
	await page.getByRole('option', { name: 'Everyone' }).click();
	await expect(card(page, 'expense')).toHaveText([/^Group expense120\.00$/]);
	await expect(page.getByText('90.00', { exact: true })).toBeVisible();
	await expect(page.locator('.MuiAccordionSummary-root')).toHaveText([
		/^Aaron\s*needs to pay\s*Alice \(you\)15\.00$/,
		/^Chloe\s*needs to pay\s*Alice \(you\)30\.00$/,
	]);
	await expect(page.getByText('Total', { exact: true })).toHaveCount(0);
});

test('shows expense totals, category bars, and outstanding balances', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	await expect(
		page.getByRole('combobox', { name: 'Summary for' }),
	).toContainText('Alice');
	await expect(page.getByText('My expense')).toBeVisible();
	await expect(page.getByText('Group expense')).toBeVisible();
	await expect(page.getByText('Food')).toBeVisible();
	await expect(page.getByText('Transport')).toBeVisible();
	await expect(page.getByText('Who I need to pay')).toBeVisible();
	await expect(page.getByText('Who needs to pay me')).toBeVisible();
	await expect(balanceRow(page, 'Bob')).toBeVisible();
});

test('groups summary by date', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	const summaryGroupBy = page
		.getByRole('button', { name: 'Group expenses by' })
		.first();
	await summaryGroupBy.click();
	await page.getByRole('menuitem', { name: 'By date' }).click();

	await expect(page.getByText('Thu, 21 Mar 2024').first()).toBeVisible();
	await expect(page.getByText('Wed, 20 Mar 2024').first()).toBeVisible();

	await summaryGroupBy.click();
	await expect(page.getByRole('menuitem', { name: 'By date' })).toHaveClass(
		/Mui-selected/,
	);
});

test('shows summary for another selected member', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	await selectMember(page, 'Bob');
	await expect(page.getByText("Bob's expense")).toBeVisible();
	await expect(page.getByText('Who Bob needs to pay')).toBeVisible();

	await balanceRow(page, 'Alice').click();
	await expect(balanceSplits(page)).toHaveText([
		/Dinner.*30\.00$/,
		/Cab.*-15\.00$/,
	]);
});

test('expands a member to the splits that make up their balance', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	const bobRow = balanceRow(page, 'Bob');
	const splits = balanceSplits(page);
	await expect(bobRow).toHaveText(/^Bob15\.00$/);
	await expect(bobRow).toHaveAttribute('aria-expanded', 'false');
	await expect(splits).toHaveCount(0);

	await bobRow.click();
	await expect(bobRow).toHaveAttribute('aria-expanded', 'true');
	await expect(splits).toHaveText([/Dinner.*30\.00$/, /Cab.*-15\.00$/]);

	await bobRow.press('Enter');
	await expect(splits).toHaveCount(0);
});

test('expands and collapses every member at once', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	const splits = balanceSplits(page);
	await balanceRow(page, 'Bob').click();
	await expect(splits).toHaveCount(2);

	await page.getByRole('button', { name: 'Expand all' }).click();
	await expect(splits).toHaveCount(3);

	await page.getByRole('button', { name: 'Collapse all' }).click();
	await expect(splits).toHaveCount(0);
});

function mixedCurrencySeed({ withUnknown = false } = {}): E2ESeed {
	return {
		user: baseUser,
		groups: [
			{
				...tripGroup,
				members: [
					{ id: baseUser.hashedId, name: baseUser.name },
					{ id: bob.id, name: bob.name },
				],
				expenses: [
					{
						id: 'exp-thb',
						amount: 100,
						currency: 'THB',
						category: 'Food',
						paidOn: now,
						paidByMemberId: baseUser.hashedId,
					},
					{
						id: 'exp-jpy',
						amount: 400,
						currency: 'JPY',
						category: 'Food',
						paidOn: now,
						paidByMemberId: bob.id,
					},
					...(withUnknown
						? [
								{
									id: 'exp-old',
									amount: 10,
									category: 'Food',
									paidOn: now,
									paidByMemberId: baseUser.hashedId,
								},
							]
						: []),
				],
				splits: [
					{
						id: 's1',
						expenseId: 'exp-thb',
						memberId: baseUser.hashedId,
						amount: 50,
					},
					{ id: 's2', expenseId: 'exp-thb', memberId: bob.id, amount: 50 },
					{
						id: 's3',
						expenseId: 'exp-jpy',
						memberId: baseUser.hashedId,
						amount: 200,
					},
					{ id: 's4', expenseId: 'exp-jpy', memberId: bob.id, amount: 200 },
					...(withUnknown
						? [{ id: 's5', expenseId: 'exp-old', memberId: bob.id, amount: 10 }]
						: []),
				],
			},
		],
	};
}

async function mockThbRates(page: Page, rates: Record<string, number> | null) {
	await page.route('**/currency-api@*/v1/currencies/thb.json', (route) =>
		rates
			? route.fulfill({
					json: {
						date: dayjs().subtract(1, 'day').format('YYYY-MM-DD'),
						thb: rates,
					},
				})
			: route.abort(),
	);
}

async function convertTo(page: Page, option: string) {
	await page.getByRole('combobox', { name: 'Currency' }).click();
	await page.getByRole('option', { name: option }).click();
}

const card = (page: Page, label: string) =>
	page.locator('.MuiCard-root').filter({ hasText: label });

test('hides the currency select when the group uses one currency', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	await expect(page.getByText('My expense')).toBeVisible();
	await expect(page.getByRole('combobox', { name: 'Currency' })).toHaveCount(0);
});

test('shows mixed currencies separately by default', async ({ page }) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		mixedCurrencySeed({ withUnknown: true }),
	);

	await expect(page.getByRole('combobox', { name: 'Currency' })).toContainText(
		'As spent',
	);
	await expect(card(page, 'My expense')).toHaveText(
		/^My expense¥200\.00฿50\.00$/,
	);
	await expect(card(page, 'Group expense')).toHaveText(
		/^Group expense¥400\.00฿100\.0010\.00$/,
	);
	await expect(page.getByText('฿ Thai Baht')).toBeVisible();
	await expect(page.getByText('¥ Japanese Yen')).toBeVisible();

	const bobRows = balanceRow(page, 'Bob');
	await expect(bobRows).toHaveCount(2);
	await expect(bobRows.nth(0)).toHaveText(/^Bob¥200\.00$/);
	await expect(bobRows.nth(1)).toHaveText(/^Bob฿50\.0010\.00$/);
	await expect(
		page.getByText('Total', { exact: true }).nth(1).locator('..'),
	).toHaveText(/^Total฿50\.0010\.00$/);

	await bobRows.nth(1).click();
	await expect(balanceSplits(page)).toHaveText([/2024฿50\.00$/, /202410\.00$/]);

	await selectMember(page, 'Everyone');
	await expect(page.locator('.MuiAccordionSummary-root')).toHaveText([
		/^Alice \(you\)\s*needs to pay\s*Bob¥200\.00$/,
		/^Bob\s*needs to pay\s*Alice \(you\)฿50\.0010\.00$/,
	]);
});

test('converts to a currency with fetched and edited rates', async ({
	page,
}) => {
	await mockThbRates(page, { jpy: 4, thb: 1 });
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		mixedCurrencySeed(),
	);

	await convertTo(page, '฿ THB · Thai Baht');
	await expect(
		page.getByText('Converted at rates from yesterday'),
	).toBeVisible();
	await expect(card(page, 'My expense')).toHaveText(/My expense฿100\.00$/);
	await expect(card(page, 'Group expense')).toHaveText(
		/Group expense฿200\.00$/,
	);
	await expect(page.getByText('No one')).toHaveCount(2);

	await page.getByRole('button', { name: 'Conversion rates' }).click();
	const rate = page.getByLabel('Japanese Yen');
	await expect(rate).toHaveValue('0.25');
	await rate.fill('0.5');
	await page.getByRole('button', { name: 'Done' }).click();

	await expect(page.getByText('Converted at custom rates')).toBeVisible();
	await expect(card(page, 'My expense')).toHaveText(/My expense฿150\.00$/);
	await expect(balanceRow(page, 'Bob')).toHaveText(/^Bob฿50\.00$/);

	await page.getByRole('button', { name: 'Conversion rates' }).click();
	await page.getByRole('button', { name: 'Reset JPY rate' }).click();
	await expect(rate).toHaveValue('0.25');
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(card(page, 'My expense')).toHaveText(/My expense฿100\.00$/);
});

test('keeps expenses without a currency unconverted', async ({ page }) => {
	await mockThbRates(page, { jpy: 4, thb: 1 });
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		mixedCurrencySeed({ withUnknown: true }),
	);

	await convertTo(page, '฿ THB · Thai Baht');
	await expect(card(page, 'Group expense')).toHaveText(
		/^Group expense฿200\.0010\.00$/,
	);
	await expect(
		page.getByText('No currency · not converted').first(),
	).toBeVisible();
});

test('skips conversion when only expenses without a currency remain', async ({
	page,
}) => {
	const rateRequests: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('currency-api'))
			rateRequests.push(request.url());
	});
	const seed = mixedCurrencySeed();
	seed.groups![0]!.expenses![1]!.currency = '';
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=summary`, seed);

	await convertTo(page, '฿ THB · Thai Baht');
	await expect(card(page, 'My expense')).toHaveText(
		/^My expense฿50\.00200\.00$/,
	);
	await expect(
		page.getByRole('button', { name: 'Conversion rates' }),
	).toHaveCount(0);
	expect(rateRequests).toEqual([]);
});

test('lets rates be entered manually when fetching fails', async ({ page }) => {
	await mockThbRates(page, null);
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		mixedCurrencySeed(),
	);

	await convertTo(page, '฿ THB · Thai Baht');
	await expect(
		page.getByText('Rates unavailable — enter manually'),
	).toBeVisible();
	await expect(card(page, 'My expense')).toContainText('¥200.00');

	await page.getByRole('button', { name: 'Conversion rates' }).click();
	await page.getByLabel('Japanese Yen').fill('0.25');
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(card(page, 'My expense')).toHaveText(/My expense฿100\.00$/);
});

test('shows empty outstanding sections when there is no balance', async ({
	page,
}) => {
	await gotoSeededRoute(page, `/groups/${tripGroup.id}?tab=summary`, {
		user: baseUser,
		groups: [
			{
				...tripGroup,
				members: [
					{ id: baseUser.hashedId, name: baseUser.name },
					{ id: 'hashed-bob', name: 'Bob' },
				],
			},
		],
	});

	await expect(page.getByText('No one').first()).toBeVisible();
});

test('downloads the summary as an image that reads the same for anyone', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	await page.getByRole('button', { name: 'Share as image' }).click();
	const dialog = page.getByRole('dialog', { name: 'Share summary image' });
	await expect(
		dialog.getByRole('img', { name: 'Trip: Summary for Alice' }),
	).toBeVisible();

	const content = page.getByTestId('summary-image');
	await expect(content).toContainText("Alice's expense");
	await expect(content).toContainText(/Updated \d{1,2} \w+ \d{4} \d{2}:\d{2}/);
	await expect(content).toContainText('Who needs to pay Alice');
	await expect(content).not.toContainText('(you)');
	await expect(content.locator('button')).toHaveCount(0);

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		dialog.getByRole('link', { name: 'Download' }).click(),
	]);
	expect(download.suggestedFilename()).toMatch(/^Trip-summary-\d{8}\.png$/);
});

test('switches who the image summarizes from the share dialog', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	await page.getByRole('button', { name: 'Share as image' }).click();
	const image = page.getByRole('img', { name: 'Trip: Summary for Alice' });
	await expect(image).toBeVisible();
	const aliceSrc = await image.getAttribute('src');

	await selectMember(page, 'Bob');

	const bobImage = page.getByRole('img', { name: 'Trip: Summary for Bob' });
	await expect(bobImage).not.toHaveAttribute('src', aliceSrc!);
	await expect(page.getByTestId('summary-image')).toContainText(
		"Bob's expense",
	);
	await expect(page.getByRole('link', { name: 'Download' })).toBeEnabled();
});

test('includes the expenses behind each balance in the image on request', async ({
	page,
}) => {
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		buildFullGroupSeed(),
	);

	await page.getByRole('button', { name: 'Share as image' }).click();
	const dialog = page.getByRole('dialog', { name: 'Share summary image' });
	const image = dialog.getByRole('img', { name: 'Trip: Summary for Alice' });
	const imageHeight = () =>
		image.evaluate((img: HTMLImageElement) => img.naturalHeight);
	await expect(image).toBeVisible();
	await expect.poll(imageHeight).toBeGreaterThan(0);
	const heightWithoutDetails = await imageHeight();

	const content = page.getByTestId('summary-image');
	await expect(content).not.toContainText('Dinner');
	await dialog.getByRole('switch', { name: 'Include expense details' }).check();
	await expect(content).toContainText('Dinner- Thu, 21 Mar 2024');
	await expect.poll(imageHeight).toBeGreaterThan(heightWithoutDetails);
	await expect(dialog.getByRole('link', { name: 'Download' })).toBeEnabled();
});

test('redraws the image when conversion rates arrive after it opens', async ({
	page,
}) => {
	const ratesGate = Promise.withResolvers<void>();
	await page.route(
		'**/currency-api@*/v1/currencies/thb.json',
		async (route) => {
			await ratesGate.promise;
			await route.fulfill({
				json: { date: '2024-03-20', thb: { jpy: 4, thb: 1 } },
			});
		},
	);
	await gotoSeededRoute(
		page,
		`/groups/${tripGroup.id}?tab=summary`,
		mixedCurrencySeed(),
	);
	await convertTo(page, '฿ THB · Thai Baht');

	await page.getByRole('button', { name: 'Share as image' }).click();
	const image = page.getByRole('img', { name: 'Trip: Summary for Alice' });
	await expect(image).toBeVisible();
	const unconvertedSrc = await image.getAttribute('src');

	ratesGate.resolve();
	await expect(page.getByTestId('summary-image')).toContainText(
		'Converted at rates from 20 Mar 2024',
	);
	await expect(image).not.toHaveAttribute('src', unconvertedSrc!);
});

test.describe('in an iOS home screen app', () => {
	test.use({
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
	});

	test('shares the summary image and leaves out download', async ({ page }) => {
		await page.addInitScript(() => {
			Object.assign(navigator, {
				standalone: true,
				canShare: () => true,
				share: async ({ files }: { files: File[] }) => {
					document.title = `${files[0]!.type} ${files[0]!.size > 0}`;
				},
			});
		});
		await gotoSeededRoute(
			page,
			`/groups/${tripGroup.id}?tab=summary`,
			buildFullGroupSeed(),
		);

		await page.getByRole('button', { name: 'Share as image' }).click();
		const dialog = page.getByRole('dialog', { name: 'Share summary image' });
		await dialog.getByRole('button', { name: 'Share' }).click();

		await expect(page).toHaveTitle('image/png true');
		await expect(dialog.getByRole('link', { name: 'Download' })).toHaveCount(0);
	});
});
