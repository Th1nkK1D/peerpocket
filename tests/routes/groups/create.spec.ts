import { expect, test } from '@playwright/test';

import { createUserFromLanding, gotoSeededRoute } from '../../mocks/playwright';

test('creates a group, shows share controls, and navigates from the share step', async ({
	page,
}) => {
	await createUserFromLanding(page);
	await page.goto('/groups/create');

	await page.getByLabel('Group name').fill('Weekend Trip');
	await page.getByRole('button', { name: 'Create Group' }).click();

	await expect(page.getByText('Your group has been created!')).toBeVisible();
	await expect(page.getByLabel('Copy link')).toBeVisible();
	const sharedLink = page.getByRole('textbox');
	await expect(sharedLink).toHaveValue(/\/groups\/join#id=/);

	await page.getByLabel('Copy link').click();
	await expect
		.poll(() =>
			page.evaluate(() => (navigator.clipboard as { value?: string }).value),
		)
		.toBe(await sharedLink.inputValue());

	await page.getByRole('link', { name: 'Return home' }).click();
	await expect(page).toHaveURL(/\/groups$/);
});

test('syncs a joining friend while the share step is still open', async ({
	page,
	browser,
}) => {
	await createUserFromLanding(page);
	await page.goto('/groups/create');
	await page.getByLabel('Group name').fill('Weekend Trip');
	await page.getByRole('button', { name: 'Create Group' }).click();
	await expect(page.getByText('Waiting for friends to join')).toBeVisible();
	const inviteLink = await page.getByRole('textbox').inputValue();

	const friendContext = await browser.newContext();
	const friendPage = await friendContext.newPage();
	await gotoSeededRoute(friendPage, inviteLink, {
		enableRelay: true,
		user: { id: 'user-bob', hashedId: 'hashed-bob', name: 'Bob' },
	});
	await friendPage.getByRole('button', { name: 'Join the group' }).click();
	await expect(page.getByText('1 other')).toBeVisible();

	await expect(friendPage).toHaveURL(/[?&]tab=expenses/);
	await friendPage
		.getByRole('button', { name: 'Members', exact: true })
		.click();
	await expect(
		friendPage.getByRole('listitem').filter({ hasText: 'Alice' }),
	).toBeVisible();
	await expect(
		friendPage.getByRole('listitem').filter({ hasText: 'Bob' }),
	).toBeVisible();

	await friendContext.close();
});
