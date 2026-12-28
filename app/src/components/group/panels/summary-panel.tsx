import { Share } from '@mui/icons-material';
import { Fab, MenuItem, TextField, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import {
	type ConversionRates,
	useCurrencyConversion,
} from '../../../hooks/currency-conversion';
import { safeFileName } from '../../../utils/format';
import {
	type GroupBy,
	sortByName,
	summarizeByCurrency,
	type Transaction,
} from '../../../utils/summary';
import { FabsContainer } from '../../ui/fabs-container';
import { CurrencySelect } from '../currency-select';
import { MemberName } from '../member-name';
import { SummaryImageDialog } from '../summary-image-dialog';
import { SummarySections } from '../summary-sections';
import type { PanelProps } from './types';

const EVERYONE = 'everyone';

export function SummaryPanel({ user, group, userGroupInfo }: PanelProps) {
	const currentUser = user.useValues();

	const expenses = group.useTableRows('expenses');
	const splits = group.useTableRows('splits');
	const members = group.useTableRows('members', sortByName);
	const lastUpdated = group.useLastUpdated();
	const [selection, setSelection] = useState(currentUser.hashedId);
	const selectedMember = members.find((member) => member.id === selection);

	const [groupBy, setGroupBy] = useState<GroupBy>('category');
	const [isImageOpen, setIsImageOpen] = useState(false);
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

	const sections = {
		summaries,
		transactions,
		members,
		selectedMember,
		target,
		groupBy,
	};
	const summaryFor = selectedMember?.name ?? 'everyone';
	const ratesNote = staticRatesNote(conversion.rates);
	const memberSelect = (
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
	);

	return (
		<>
			<div className="flex flex-1 flex-col">
				<SummarySections
					{...sections}
					currentUserId={currentUser.hashedId}
					onGroupByChange={setGroupBy}
				>
					{memberSelect}

					<CurrencySelect conversion={conversion} />
				</SummarySections>
			</div>

			{transactions.length ? (
				<FabsContainer>
					<Fab
						color="primary"
						aria-label="Share as image"
						onClick={() => setIsImageOpen(true)}
					>
						<Share />
					</Fab>
				</FabsContainer>
			) : null}

			{isImageOpen ? (
				<SummaryImageDialog
					key={conversion.rates.status}
					fileName={`${safeFileName(userGroupInfo.name)}-summary-${dayjs().format('YYYYMMDD')}.png`}
					alt={`${userGroupInfo.name}: Summary for ${summaryFor}`}
					onClose={() => setIsImageOpen(false)}
					controls={memberSelect}
					contentKey={selectedMember?.id ?? EVERYONE}
				>
					{(showDetails) => (
						<SummarySections {...sections} showDetails={showDetails}>
							<div className="mb-2">
								<Typography
									variant="h4"
									component="p"
									className="font-grandstander font-semibold break-words text-primary"
								>
									{userGroupInfo.name}
								</Typography>
								<Typography variant="h6" component="p" color="textSecondary">
									Summary for {summaryFor}
								</Typography>
								{ratesNote ? (
									<Typography variant="body2" color="textSecondary">
										{ratesNote}
									</Typography>
								) : null}
								{lastUpdated ? (
									<Typography variant="body2" color="textDisabled">
										Updated {dayjs(lastUpdated).format('D MMM YYYY HH:mm')}
									</Typography>
								) : null}
							</div>
						</SummarySections>
					)}
				</SummaryImageDialog>
			) : null}
		</>
	);
}

function staticRatesNote({ target, hasEdits, status, date }: ConversionRates) {
	if (!target) return null;
	if (hasEdits) return 'Converted at custom rates';
	return status === 'ready'
		? `Converted at rates from ${dayjs(date).format('D MMM YYYY')}`
		: null;
}
