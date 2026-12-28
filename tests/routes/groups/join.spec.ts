import { type Browser, expect, test } from '@playwright/test';

import {
	baseUser,
	type E2EMemberSeed,
	gotoSeededRoute,
	installAppMocks,
	now,
	readGroupStoreTables,
} from '../../mocks/playwright';

const joinUrl = '/groups/join#id=group-party&name=Party';

test('waits for the first sync after joining and can skip it', async ({
	page,
}) => {
	await gotoSeededRoute(page, joinUrl, {
		enableRelay: true,
		user: baseUser,
	});

	await expect(page.getByText("You've been invited to")).toBeVisible();
	await page.getByRole('button', { name: 'Join the group' }).click();

	await expect(page.getByText('Waiting for the first sync')).toBeVisible();
	await expect(
		page.getByText('A friend must have this group open'),
	).toBeVisible();
	await page.getByRole('button', { name: 'Skip for now' }).click();
	await expect(page).toHaveURL(/\/groups\/group-party[?&]tab=expenses/);
});

test('says when the first sync is held up by being offline', async ({
	page,
}) => {
	await gotoSeededRoute(page, joinUrl, { user: baseUser });
	await page.getByRole('button', { name: 'Join the group' }).click();

	await expect(page.getByText("You're offline")).toBeVisible();
	await expect(
		page.getByText('A friend must have this group open'),
	).toBeHidden();
});

test('shows a second invite opened in the same tab', async ({ page }) => {
	await gotoSeededRoute(page, joinUrl, { user: baseUser });
	const openInvite = (name: string) =>
		page.evaluate((name) => {
			window.location.hash = `id=group-${name}&name=${name}`;
		}, name);

	await expect(page.getByRole('heading', { name: 'Party' })).toBeVisible();
	await openInvite('Picnic');
	await expect(page.getByRole('heading', { name: 'Picnic' })).toBeVisible();

	await page.getByRole('button', { name: 'Join the group' }).click();
	await expect(
		page.getByRole('button', { name: 'Skip for now' }),
	).toBeVisible();
	await openInvite('Hike');
	await expect(page.getByText("You've been invited to")).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Hike' })).toBeVisible();
});

test('redirects home when the invite is missing', async ({ page }) => {
	await gotoSeededRoute(page, '/groups/join?id=group-party&name=Party', {
		user: baseUser,
	});

	await expect(page).toHaveURL(/\/groups$/);
});

test('shows the already-joined state for existing members', async ({
	page,
}) => {
	await installAppMocks(page);
	await gotoSeededRoute(page, joinUrl, {
		user: baseUser,
		groups: [
			{
				id: 'group-party',
				name: 'Party',
				members: [
					{
						id: baseUser.hashedId,
						name: baseUser.name,
					},
				],
			},
		],
	});

	await expect(
		page.getByRole('link', { name: 'Go to the group' }),
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Return home' })).toBeVisible();
});

async function joinGroupWithPlaceholders(
	browser: Browser,
	groupId: string,
	extraMembers: E2EMemberSeed[] = [],
) {
	const hostPage = await (await browser.newContext()).newPage();
	await gotoSeededRoute(hostPage, `/groups/${groupId}?tab=members`, {
		enableRelay: true,
		user: baseUser,
		groups: [
			{
				id: groupId,
				name: 'Party',
				members: [
					{ id: baseUser.hashedId, name: baseUser.name, joinedAt: now },
					{
						id: 'placeholder-dan',
						name: 'Dan',
						joinedAt: now,
						isPlaceholder: true,
					},
					{
						id: 'placeholder-eve',
						name: 'Eve',
						joinedAt: now,
						isPlaceholder: true,
					},
					...extraMembers,
				],
				expenses: [
					{
						id: 'expense-dinner',
						amount: 90,
						category: 'Food',
						notes: 'Dinner',
						paidOn: now,
						paidByMemberId: 'placeholder-dan',
					},
				],
			},
		],
	});
	await expect(hostPage.getByText('Only you online')).toBeVisible();

	const page = await (await browser.newContext()).newPage();
	await gotoSeededRoute(page, `/groups/join#id=${groupId}&name=Party`, {
		enableRelay: true,
		user: { id: 'user-dan', hashedId: 'hashed-dan', name: 'Daniel' },
	});
	await page.getByRole('button', { name: 'Join the group' }).click();
	await expect(page.getByText('Syncing with your friends')).toBeVisible();

	return { hostPage, page };
}

test('claims a placeholder after the first sync', async ({ browser }) => {
	const groupId = 'group-first-sync-claim';
	const { hostPage, page } = await joinGroupWithPlaceholders(browser, groupId);

	await expect(
		page.getByRole('button', { name: 'Pick your name' }),
	).toBeDisabled();
	await page.getByRole('radio', { name: 'Dan' }).click();
	await page.getByRole('button', { name: "I'm Dan" }).click();

	await expect(page).toHaveURL(
		new RegExp(`/groups/${groupId}[?&]tab=expenses`),
	);
	const { members, expenses } = await readGroupStoreTables(page, groupId);
	expect(members['placeholder-dan']).toBeUndefined();
	expect(members['placeholder-eve']).toBeDefined();
	expect(members['hashed-dan'].name).toBe('Daniel');
	expect(expenses['expense-dinner'].paidByMemberId).toBe('hashed-dan');

	await expect(
		hostPage.getByRole('listitem').filter({ hasText: 'Daniel' }),
	).toBeVisible();
	await expect(hostPage.getByText('Not joined yet')).toHaveCount(1);
});

test('joins as a new member when not listed as a placeholder', async ({
	browser,
}) => {
	const groupId = 'group-first-sync-unlisted';
	const { page } = await joinGroupWithPlaceholders(browser, groupId);

	await page
		.getByRole('button', { name: 'Not listed, join as Daniel' })
		.click();

	await expect(page).toHaveURL(
		new RegExp(`/groups/${groupId}[?&]tab=expenses`),
	);
	const { members } = await readGroupStoreTables(page, groupId);
	expect(Object.keys(members)).toHaveLength(4);
});

test('does not ask a returning member to claim a placeholder', async ({
	browser,
}) => {
	const groupId = 'group-first-sync-returning';
	const { page } = await joinGroupWithPlaceholders(browser, groupId, [
		{ id: 'hashed-dan', name: 'Daniel', joinedAt: now },
	]);

	await expect(page).toHaveURL(
		new RegExp(`/groups/${groupId}[?&]tab=expenses`),
	);
	const { members } = await readGroupStoreTables(page, groupId);
	expect(members['placeholder-dan']).toBeDefined();
	expect(members['hashed-dan'].joinedAt).toBe(now);
});
