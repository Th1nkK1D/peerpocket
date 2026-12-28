import { Typography } from '@mui/material';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';

import { categoryNameEmojiMap } from '../../constants/expense';
import {
	currencyName,
	currencySymbol,
	formatAmount,
} from '../../utils/currency';
import { formatRelativeDay } from '../../utils/format';
import {
	type CurrencySummary,
	type GroupBy,
	groupKeys,
	listGroupDebts,
	mergeMemberBalances,
	type Transaction,
} from '../../utils/summary';
import { BalanceSection } from './balance-section';
import { ExpenseGroupByBar } from './expense-groupby-bar';
import { StackHorizontalBarChart } from './stack-horizontal-bar-chart';
import { TotalExpenseCard } from './total-expense-card';

interface SummarySectionsProps {
	summaries: CurrencySummary[];
	transactions: Transaction[];
	members: { id: string; name: string }[];
	selectedMember?: { id: string; name: string };
	target: string | null;
	groupBy: GroupBy;
	currentUserId?: string;
	onGroupByChange?: (groupBy: GroupBy) => void;
	showDetails?: boolean;
	children?: ReactNode;
}

export function SummarySections({
	summaries,
	transactions,
	members,
	selectedMember,
	target,
	groupBy,
	currentUserId,
	onGroupByChange,
	showDetails,
	children,
}: SummarySectionsProps) {
	const isStatic = !onGroupByChange;
	const isCurrentUser = !!selectedMember && selectedMember.id === currentUserId;

	function totals(field: 'myTotal' | 'groupTotal') {
		return summaries.map(({ currency, chartData }) => ({
			currency,
			amount: chartData.reduce((sum, row) => sum + row[field], 0),
		}));
	}

	function formatChartLabel(key: string) {
		if (groupBy === 'category')
			return `${categoryNameEmojiMap.get(key)} ${key}`;
		return isStatic
			? dayjs(key).format('ddd, D MMM YYYY')
			: formatRelativeDay(key, { weekday: true });
	}

	return (
		<div className="flex flex-col gap-10 p-3">
			<div className="flex flex-col gap-3">
				{children}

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
						className={selectedMember ? 'opacity-70' : 'text-secondary'}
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
						onGroupByChange={onGroupByChange}
					/>
					<div className="flex flex-col gap-3">
						{summaries.map((summary) => (
							<div key={summary.currency} className="flex flex-col">
								{summaries.length > 1 ? (
									<Typography variant="overline" color="textSecondary">
										{currencyLabel(summary.currency, target)}
									</Typography>
								) : null}
								<StackHorizontalBarChart
									groupOnly={!selectedMember}
									data={summary.chartData}
									formatValue={(value) => formatAmount(value, summary.currency)}
									formatLabel={formatChartLabel}
								/>
							</div>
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
							currentUserId={currentUserId}
							items={mergeMemberBalances(summaries, 'toPayThem')}
							isStatic={isStatic}
							showDetails={showDetails}
						/>
						<BalanceSection
							label={
								isCurrentUser
									? 'Who needs to pay me'
									: `Who needs to pay ${selectedMember.name}`
							}
							currentUserId={currentUserId}
							items={mergeMemberBalances(summaries, 'toPayMe')}
							isStatic={isStatic}
							showDetails={showDetails}
						/>
					</>
				) : (
					<BalanceSection
						label="Who needs to pay whom"
						hideTotal
						currentUserId={currentUserId}
						items={listGroupDebts(transactions, members, target)}
						isStatic={isStatic}
						showDetails={showDetails}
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
