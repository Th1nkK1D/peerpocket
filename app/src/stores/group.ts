import { createSyncStore } from './sync-store';
import type { UserStore } from './user';

export const GROUP_STORE_PREFIX = 'group';

const valuesSchema = {} as const;

const tablesSchema = {
	members: {
		name: { type: 'string', default: '' },
		joinedAt: { type: 'number', default: 0 },
		isPlaceholder: { type: 'boolean' },
		claimedAt: { type: 'number' },
	},
	expenses: {
		amount: { type: 'number', default: 0 },
		currency: { type: 'string', default: '' },
		category: { type: 'string', default: '' },
		notes: { type: 'string', default: '' },
		paidOn: { type: 'number', default: 0 },
		paidByMemberId: { type: 'string', default: '' },
		createdAt: { type: 'number', default: 0 },
		updatedAt: { type: 'number' },
	},
	splits: {
		expenseId: { type: 'string', default: '' },
		memberId: { type: 'string', default: '' },
		amount: { type: 'number', default: 0 },
		settledAt: { type: 'number' },
	},
	claims: {
		hashedId: { type: 'string', default: '' },
		claimedAt: { type: 'number', default: 0 },
	},
} as const;

export const setupGroupStore = (storeId: string) =>
	createSyncStore(storeId, valuesSchema, tablesSchema);

export type GroupStore = Awaited<ReturnType<typeof setupGroupStore>>;

export function ensureSelfMember(
	group: GroupStore,
	user: UserStore,
	groupId: string,
) {
	const hashedId = user.getValue('hashedId') as string;
	if (group.hasRow('members', hashedId)) return;

	group.setRow('members', hashedId, {
		name: user.getValue('name') as string,
		joinedAt: user.getCell('groups', groupId, 'joinedAt'),
	});
}
