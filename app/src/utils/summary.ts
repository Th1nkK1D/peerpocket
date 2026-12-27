import { groups } from 'd3-array';
import dayjs from 'dayjs';

import { compareCurrency } from './currency';

export type GroupBy = 'category' | 'date';

export type Transaction = {
	id: string;
	notes: string;
	currency: string;
	category: string;
	paidOn: number;
	paidByMemberId: string;
	memberId: string;
	amount: number;
};

export type Amount = { currency: string; amount: number };

type Balance = {
	key: string;
	name: string;
	amount: number;
	transactions: Transaction[];
};

export type MemberBalance = {
	key: string;
	memberId: string;
	name: string;
	creditor?: { id: string; name: string };
	amounts: Amount[];
	transactions: Transaction[];
};

export const groupKeys: Record<GroupBy, (transaction: Transaction) => string> =
	{
		category: (transaction) => transaction.category,
		date: (transaction) => dayjs(transaction.paidOn).format('YYYY-MM-DD'),
	};

/** Splits transactions per currency, with `firstCurrency` leading and no-currency last. */
function groupByCurrency(
	transactions: Transaction[],
	firstCurrency: string | null,
) {
	return groups(transactions, (transaction) => transaction.currency).sort(
		([a], [z]) =>
			a === firstCurrency
				? -1
				: z === firstCurrency
					? 1
					: compareCurrency(a, z),
	);
}

export function summarizeByCurrency(
	transactions: Transaction[],
	{
		firstCurrency,
		groupBy,
		memberId,
		members,
	}: {
		firstCurrency: string | null;
		groupBy: GroupBy;
		memberId: string | undefined;
		members: { id: string; name: string }[];
	},
) {
	return groupByCurrency(transactions, firstCurrency).map(
		([currency, currencyTransactions]) => ({
			currency,
			chartData: buildChartData(currencyTransactions, groupBy, memberId),
			balances: buildBalances(currencyTransactions, members, memberId),
		}),
	);
}

export type CurrencySummary = ReturnType<typeof summarizeByCurrency>[number];

export function mergeMemberBalances(
	summaries: Pick<CurrencySummary, 'currency' | 'balances'>[],
	direction: 'toPayThem' | 'toPayMe',
) {
	const rows = new Map<string, MemberBalance>();
	for (const { currency, balances } of summaries) {
		for (const { key, name, amount, transactions } of balances[direction]) {
			const row = rows.get(key) ?? {
				key,
				memberId: key,
				name,
				amounts: [],
				transactions: [],
			};
			row.amounts.push({ currency, amount });
			row.transactions.push(...transactions);
			rows.set(key, row);
		}
	}
	return sortByAmount([...rows.values()]);
}

export function listGroupDebts(
	transactions: Transaction[],
	members: { id: string; name: string }[],
	firstCurrency: string | null,
): MemberBalance[] {
	const currencies = groupByCurrency(transactions, firstCurrency);

	return sortByName(members).flatMap((debtor) =>
		sortByName(
			mergeMemberBalances(
				currencies.map(([currency, currencyTransactions]) => ({
					currency,
					balances: buildBalances(currencyTransactions, members, debtor.id),
				})),
				'toPayThem',
			),
		).map((creditor) => ({
			...creditor,
			key: `${debtor.id}-${creditor.memberId}`,
			memberId: debtor.id,
			name: debtor.name,
			creditor: { id: creditor.memberId, name: creditor.name },
		})),
	);
}

export function sortByName<T extends { name?: string }>(items: T[]) {
	return [...items].sort((a, z) => (a.name ?? '').localeCompare(z.name ?? ''));
}

function sortByAmount<T extends { amounts: Amount[] }>(items: T[]) {
	return [...items].sort(
		(a, z) => (z.amounts[0]?.amount ?? 0) - (a.amounts[0]?.amount ?? 0),
	);
}

export function totalAmounts(items: { amounts: Amount[] }[]): Amount[] {
	const totals = new Map<string, number>();
	for (const { currency, amount } of sortByAmount(items).flatMap(
		(item) => item.amounts,
	)) {
		totals.set(currency, (totals.get(currency) ?? 0) + amount);
	}
	return [...totals].map(([currency, amount]) => ({ currency, amount }));
}

function sumAmounts(transactions: Transaction[]) {
	return transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
}

function buildChartData(
	transactions: Transaction[],
	groupBy: GroupBy,
	memberId: string | undefined,
) {
	return groups(transactions, groupKeys[groupBy])
		.map(([key, keyTransactions]) => ({
			category: key,
			myTotal: sumAmounts(
				keyTransactions.filter(
					(transaction) => transaction.memberId === memberId,
				),
			),
			groupTotal: sumAmounts(keyTransactions),
		}))
		.sort((a, z) =>
			groupBy === 'category'
				? z.myTotal - a.myTotal || z.groupTotal - a.groupTotal
				: z.category.localeCompare(a.category),
		);
}

function netTransactions(owed: Transaction[], offsetting: Transaction[]) {
	return [
		...owed,
		...offsetting.map((transaction) => ({
			...transaction,
			amount: -transaction.amount,
		})),
	].sort((a, z) => z.paidOn - a.paidOn);
}

function buildBalances(
	transactions: Transaction[],
	members: { id: string; name: string }[],
	memberId: string | undefined,
) {
	const balances = { toPayThem: [] as Balance[], toPayMe: [] as Balance[] };

	for (const { id, name } of members) {
		if (id === memberId) continue;

		const forThem = transactions.filter(
			(transaction) =>
				transaction.paidByMemberId === memberId && transaction.memberId === id,
		);
		const forMe = transactions.filter(
			(transaction) =>
				transaction.paidByMemberId === id && transaction.memberId === memberId,
		);
		const iPaidThem = sumAmounts(forThem);
		const theyPaidMe = sumAmounts(forMe);

		if (iPaidThem > theyPaidMe) {
			balances.toPayMe.push({
				key: id,
				name,
				amount: iPaidThem - theyPaidMe,
				transactions: netTransactions(forThem, forMe),
			});
		} else if (iPaidThem < theyPaidMe) {
			balances.toPayThem.push({
				key: id,
				name,
				amount: theyPaidMe - iPaidThem,
				transactions: netTransactions(forMe, forThem),
			});
		}
	}

	return balances;
}
