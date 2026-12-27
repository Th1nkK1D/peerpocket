import { MenuItem, TextField, Typography } from '@mui/material';
import { useMemo, useState } from 'react';

import { categoryNameEmojiMap } from '../../../constants/expense';
import { useCurrencyConversion } from '../../../hooks/currency-conversion';
import {
	currencyName,
	currencySymbol,
	formatAmount,
} from '../../../utils/currency';
import { formatRelativeDay } from '../../../utils/format';
import {
	type CurrencySummary,
	type GroupBy,
	groupKeys,
	listGroupDebts,
	mergeMemberBalances,
	sortByName,
	summarizeByCurrency,
	type Transaction,
} from '../../../utils/summary';
import { BalanceSection } from '../balance-section';
import { CurrencySelect } from '../currency-select';
import { ExpenseGroupByBar } from '../expense-groupby-bar';
import { MemberName } from '../member-name';
import { StackHorizontalBarChart } from '../stack-horizontal-bar-chart';
import { TotalExpenseCard } from '../total-expense-card';
import type { PanelProps } from './types';

const EVERYONE = 'everyone';

export function SummaryPanel({ user, group }: PanelProps) {
	const currentUser = user.useValues();

	const expenses = group.useTableRows('expenses');
	const splits = group.useTableRows('splits');
	const members = group.useTableRows('members', sortByName);
	const [selection, setSelection] = useState(currentUser.hashedId);
	const selectedMember = members.find((member) => member.id === selection);
	const isCurrentUser = selectedMember?.id === currentUser.hashedId;

	const [groupBy, setGroupBy] = useState<GroupBy>('category');
	const conversion = useCurrencyConversion(expenses);
	const { convert, target } = conversion;

	const transactions = useMemo<Transaction[]>(
		() =>
			expenses.flatMap((expense) =>
				splits
					.filter((split) => split.expenseId === expense.id)
					.map((split) => ({
						...convert(expense.currency, split.amount),
						id: split.id,
						notes: expense.notes,
						category: expense.category,
						paidOn: expense.paidOn,
						paidByMemberId: expense.paidByMemberId,
						memberId: split.memberId,
					})),
			),
		[expenses, splits, convert],
	);

	const summaries = useMemo(
		() =>
			summarizeByCurrency(transactions, {
				firstCurrency: target,
				groupBy,
				memberId: selectedMember?.id,
				members,
			}),
		[transactions, target, groupBy, selectedMember?.id, members],
	);

	function totals(field: 'myTotal' | 'groupTotal') {
		return summaries.map(({ currency, chartData }) => ({
			currency,
			amount: chartData.reduce((sum, row) => sum + row[field], 0),
		}));
	}

	return (
		<div className="flex flex-col gap-10 p-3">
			<div className="flex flex-col gap-3">
				<TextField
					select
					label="Summary for"
					value={selectedMember?.id ?? EVERYONE}
					onChange={(event) => setSelection(event.target.value)}
					fullWidth
					size="small"
					className="mt-1"
				>
					<MenuItem value={EVERYONE}>Everyone</MenuItem>
					{members.map((member) => (
						<MenuItem key={member.id} value={member.id}>
							<MemberName
								name={member.name}
								isYou={member.id === currentUser.hashedId}
							/>
						</MenuItem>
					))}
				</TextField>

				<CurrencySelect conversion={conversion} />

				<div className="grid auto-cols-fr grid-flow-col gap-2">
					{selectedMember ? (
						<TotalExpenseCard
							className="text-secondary"
							label={
								isCurrentUser
									? 'My expense'
									: `${selectedMember.name}'s expense`
							}
							totals={totals('myTotal')}
						/>
					) : null}
					<TotalExpenseCard
						className="opacity-70"
						label="Group expense"
						totals={totals('groupTotal')}
					/>
				</div>
				<div className="flex flex-col">
					<ExpenseGroupByBar
						count={new Set(transactions.map(groupKeys[groupBy])).size}
						label={
							groupBy === 'category'
								? ['category', 'categories']
								: ['date', 'dates']
						}
						groupBy={groupBy}
						onGroupByChange={setGroupBy}
					/>
					<div className="flex flex-col gap-3">
						{summaries.map((summary) => (
							<CurrencyChart
								key={summary.currency}
								summary={summary}
								groupBy={groupBy}
								groupOnly={!selectedMember}
								label={
									summaries.length > 1
										? currencyLabel(summary.currency, target)
										: null
								}
							/>
						))}
					</div>
				</div>
			</div>

			<div className="flex flex-col gap-3">
				{selectedMember ? (
					<>
						<BalanceSection
							label={
								isCurrentUser
									? 'Who I need to pay'
									: `Who ${selectedMember.name} needs to pay`
							}
							currentUserId={currentUser.hashedId}
							items={mergeMemberBalances(summaries, 'toPayThem')}
						/>
						<BalanceSection
							label={
								isCurrentUser
									? 'Who needs to pay me'
									: `Who needs to pay ${selectedMember.name}`
							}
							currentUserId={currentUser.hashedId}
							items={mergeMemberBalances(summaries, 'toPayMe')}
						/>
					</>
				) : (
					<BalanceSection
						label="Who needs to pay whom"
						currentUserId={currentUser.hashedId}
						items={listGroupDebts(transactions, members, target)}
					/>
				)}
			</div>
		</div>
	);
}

function currencyLabel(currency: string, target: string | null) {
	const symbol = currencySymbol(currency);
	return `${symbol && symbol !== currency ? `${symbol} ` : ''}${currencyName(currency)}${
		target && currency !== target ? ' · not converted' : ''
	}`;
}

function CurrencyChart({
	summary,
	groupBy,
	groupOnly,
	label,
}: {
	summary: CurrencySummary;
	groupBy: GroupBy;
	groupOnly: boolean;
	label: string | null;
}) {
	return (
		<div className="flex flex-col">
			{label ? (
				<Typography variant="overline" color="textSecondary">
					{label}
				</Typography>
			) : null}
			<StackHorizontalBarChart
				groupOnly={groupOnly}
				data={summary.chartData}
				formatValue={(value) => formatAmount(value, summary.currency)}
				formatLabel={
					groupBy === 'date'
						? (date) => formatRelativeDay(date, { weekday: true })
						: (category) => `${categoryNameEmojiMap.get(category)} ${category}`
				}
			/>
		</div>
	);
}
