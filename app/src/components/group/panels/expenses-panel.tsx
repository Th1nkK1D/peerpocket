import { Close, Create, ShoppingBasketTwoTone } from '@mui/icons-material';
import {
	Avatar,
	Button,
	Dialog,
	DialogActions,
	DialogContent,
	DialogContentText,
	DialogTitle,
	IconButton,
	List,
	ListItem,
	ListItemAvatar,
	ListItemButton,
	ListSubheader,
	Typography,
} from '@mui/material';
import { groups } from 'd3-array';
import dayjs from 'dayjs';
import { useState } from 'react';

import { categories, categoryNameEmojiMap } from '../../../constants/expense';
import { currencyName, formatAmount } from '../../../utils/currency';
import { formatRelativeDay } from '../../../utils/format';
import { EmptyState } from '../../ui/empty-state';
import { FabsContainer } from '../../ui/fabs-container';
import { LinkButton, LinkFab } from '../../ui/links';
import { ExpenseGroupByBar } from '../expense-groupby-bar';
import { MemberAmountTable } from '../member-amount-table';
import { MemberName } from '../member-name';
import type { PanelProps } from './types';

export function ExpensesPanel({ user, group, groupId }: PanelProps) {
	const currentUser = user.useValues();

	const [groupBy, setGroupBy] = useState<'date' | 'category'>('date');

	const categoryEmojiNameMap = new Map(
		categories.map((cat) => [cat.name, `${cat.emoji} ${cat.name}`]),
	);

	const expenseByGroups = group.useTableRows('expenses', (expenses) =>
		groupBy === 'date'
			? groups(
					[...expenses].sort((a, z) => z.paidOn - a.paidOn),
					(expense) => formatRelativeDay(expense.paidOn, { weekday: true }),
				)
			: groups(
					[...expenses].sort((a, z) => a.category.localeCompare(z.category)),
					(expense) => expense.category,
				),
	);

	const splits = group.useTableRows('splits');
	const memberIdNameMap = group.useTableRows(
		'members',
		(members) => new Map(members.map((m) => [m.id, m.name])),
	);

	type ExpenseSelection = {
		expense: (typeof expenseByGroups)[number][1][number];
		relatedSplits: typeof splits;
	};

	const [openedExpense, setOpenedExpense] = useState<ExpenseSelection | null>(
		null,
	);
	const [expensePendingDelete, setExpensePendingDelete] =
		useState<ExpenseSelection | null>(null);

	function deleteExpense() {
		if (!expensePendingDelete) return;

		group.delRow('expenses', expensePendingDelete.expense.id);

		expensePendingDelete.relatedSplits.forEach((split) => {
			group.delRow('splits', split.id);
		});

		setExpensePendingDelete(null);
		setOpenedExpense(null);
	}

	return (
		<>
			<div className="flex flex-1 flex-col">
				{expenseByGroups.length === 0 ? (
					<EmptyState icon={<ShoppingBasketTwoTone fontSize="large" />}>
						No expenses yet. Add your first one whenever you're ready!
					</EmptyState>
				) : (
					<>
						<ExpenseGroupByBar
							count={expenseByGroups.reduce(
								(sum, [, expenses]) => sum + expenses.length,
								0,
							)}
							label={['record', 'records']}
							groupBy={groupBy}
							onGroupByChange={setGroupBy}
							className="pt-1 pr-2 pl-4"
						/>
						{expenseByGroups.map(([groupKey, expenses]) => (
							<List
								key={groupKey}
								subheader={
									<ListSubheader className="first-letter:uppercase">
										{groupBy === 'category'
											? (categoryEmojiNameMap.get(groupKey) ?? groupKey)
											: groupKey}
									</ListSubheader>
								}
							>
								{expenses.map((expense) => {
									const relatedSplits = splits.filter(
										(split) => split.expenseId === expense.id,
									);
									const yourSplit = relatedSplits.find(
										(split) => split.memberId === currentUser.hashedId,
									);
									const otherSplits = relatedSplits.filter(
										(split) => split.memberId !== currentUser.hashedId,
									);
									const isPaidByYou =
										expense.paidByMemberId === currentUser.hashedId;

									return (
										<ListItem key={expense.id} disablePadding>
											<ListItemButton
												onClick={() => {
													setOpenedExpense({ expense, relatedSplits });
												}}
											>
												<ListItemAvatar>
													<Avatar>
														{categoryNameEmojiMap.get(expense.category)}
													</Avatar>
												</ListItemAvatar>
												<div className="flex flex-1 flex-col">
													<div className="flex flex-row">
														<Typography className="flex-1">
															{expense.notes || expense.category}
														</Typography>
														<Typography className="text-secondary">
															{yourSplit || isPaidByYou
																? formatAmount(
																		yourSplit?.amount ?? 0,
																		expense.currency,
																	)
																: '-'}
														</Typography>
													</div>
													<div className="flex flex-row">
														<Typography
															variant="body2"
															color="textSecondary"
															className="flex-1 font-grandstander font-light"
														>
															{isPaidByYou
																? `${otherSplits.length} ${otherSplits.length === 1 ? 'person owes' : 'people owe'} you`
																: yourSplit
																	? `You owe ${memberIdNameMap.get(expense.paidByMemberId)}`
																	: ''}
														</Typography>
														<Typography variant="body2" color="textSecondary">
															Total{' '}
															{formatAmount(expense.amount, expense.currency)}
														</Typography>
													</div>
												</div>
											</ListItemButton>
										</ListItem>
									);
								})}
							</List>
						))}
					</>
				)}
			</div>

			<Dialog
				open={!!openedExpense}
				onClose={() => setOpenedExpense(null)}
				scroll="paper"
				fullWidth
			>
				{openedExpense ? (
					<>
						<DialogTitle>
							{categoryNameEmojiMap.get(openedExpense.expense.category)}{' '}
							{openedExpense.expense.notes || openedExpense.expense.category}
							<IconButton
								aria-label="Close"
								className="!absolute top-3 right-2"
								onClick={() => setOpenedExpense(null)}
							>
								<Close />
							</IconButton>
						</DialogTitle>
						<DialogContent dividers>
							<DialogContentText className="mb-1 text-sm">
								Paid by{' '}
								<MemberName
									name={memberIdNameMap.get(
										openedExpense.expense.paidByMemberId,
									)}
									isYou={
										openedExpense.expense.paidByMemberId ===
										currentUser.hashedId
									}
								/>{' '}
								on {dayjs(openedExpense.expense.paidOn).format('ddd, D MMM YY')}
								{openedExpense.expense.currency
									? ` in ${currencyName(openedExpense.expense.currency)}`
									: ''}
							</DialogContentText>
							<MemberAmountTable
								currentUserKey={currentUser.hashedId}
								items={openedExpense.relatedSplits.map((split) => ({
									key: split.memberId,
									name: memberIdNameMap.get(split.memberId),
									amounts: [
										{
											currency: openedExpense.expense.currency,
											amount: split.amount,
										},
									],
								}))}
							/>
						</DialogContent>
						<DialogActions>
							<Button
								color="error"
								onClick={() => setExpensePendingDelete(openedExpense)}
							>
								Delete
							</Button>
							<LinkButton
								variant="outlined"
								to="/groups/expense"
								search={{
									groupId,
									expenseId: openedExpense.expense.id,
								}}
							>
								Edit
							</LinkButton>
						</DialogActions>
					</>
				) : null}
			</Dialog>

			<Dialog
				open={!!expensePendingDelete}
				onClose={() => setExpensePendingDelete(null)}
			>
				<DialogTitle>Delete expense?</DialogTitle>
				<DialogContent>
					<DialogContentText>
						{expensePendingDelete ? (
							<>
								You are about to delete{' '}
								<strong>
									{expensePendingDelete.expense.notes ||
										expensePendingDelete.expense.category}
								</strong>{' '}
								for{' '}
								<strong>
									{formatAmount(
										expensePendingDelete.expense.amount,
										expensePendingDelete.expense.currency,
									)}
								</strong>
								. This expense will be deleted for everyone in the group. Are
								you sure?
							</>
						) : null}
					</DialogContentText>
				</DialogContent>
				<DialogActions>
					<Button color="inherit" onClick={() => setExpensePendingDelete(null)}>
						Cancel
					</Button>
					<Button color="error" onClick={deleteExpense}>
						Yes, delete it
					</Button>
				</DialogActions>
			</Dialog>

			<FabsContainer>
				<LinkFab
					color="primary"
					aria-label="Add new expense"
					to="/groups/expense"
					search={{ groupId }}
				>
					<Create />
				</LinkFab>
			</FabsContainer>
		</>
	);
}
