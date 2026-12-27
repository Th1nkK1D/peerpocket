import {
	Button,
	Checkbox,
	FormControlLabel,
	InputAdornment,
	TextField,
	Toolbar,
} from '@mui/material';
import { useStore } from '@tanstack/react-form';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import * as z from 'zod';

import { MemberName } from '../../components/group/member-name';
import { AuthenticatedLayout } from '../../components/layout/authenticated-layout';
import { LinkButton } from '../../components/ui/links';
import { categories } from '../../constants/expense';
import { useMuiForm } from '../../form/fields';
import { StepNavigations, StepperView, useStepper } from '../../form/stepper';
import { GROUP_STORE_PREFIX, setupGroupStore } from '../../stores/group';
import { currencySymbol, lastCurrency } from '../../utils/currency';
import { formatDecimal, roundToTwoDecimal } from '../../utils/format';
import { idHelper } from '../../utils/id';
import { sortByName } from '../../utils/summary';

export const Route = createFileRoute('/groups/expense')({
	component: RouteComponent,
	validateSearch: z.object({
		groupId: z.string().nonempty(),
		expenseId: z.string().nonempty().optional(),
	}),
	loaderDeps: ({ search: { groupId, expenseId } }) => ({ groupId, expenseId }),
	async loader({ deps, context }) {
		const { groupId, expenseId } = deps;

		if (!context.user.hasRow('groups', groupId)) {
			throw redirect({
				to: '/groups',
				replace: true,
			});
		}

		const group = await setupGroupStore(
			idHelper.createStoreId(GROUP_STORE_PREFIX, groupId),
		);
		const expense = expenseId ? group.getRow('expenses', expenseId) : null;

		if (expenseId && !expense) {
			throw redirect({
				to: '/groups/$groupId',
				params: { groupId },
				replace: true,
			});
		}

		return {
			...context,
			groupId,
			expenseId,
			expense,
			group,
		};
	},
});

function RouteComponent() {
	const { user, group, groupId, expenseId, expense } = Route.useLoaderData();
	const currentUser = user.useValues();
	const members = group.useTableRows('members', sortByName);
	const splits = group.useTableRows('splits');
	const groupName = user.getRow('groups', groupId)?.name ?? 'Add Expense';
	const existingSplits = expenseId
		? splits.filter((split) => split.expenseId === expenseId)
		: [];
	const splitAmountByMemberId = new Map(
		existingSplits.map((split) => [split.memberId, split.amount]),
	);

	const navigate = useNavigate();

	const { activeStep, setActiveStep, stepperProps } = useStepper([
		'Expense details',
		'Splits',
	]);

	const detailsForm = useMuiForm({
		validators: {
			onSubmit: z.object({
				amount: z.number(),
				currency:
					expense && !expense.currency
						? z.string()
						: z.string().nonempty('Select a currency'),
				category: z.string().nonempty(),
				notes: z.string(),
				paidByMemberId: z.string(),
				paidOn: z.instanceof(dayjs as unknown as typeof Dayjs, {
					error: 'Invalid date',
				}),
			}),
		},
		defaultValues: {
			notes: expense?.notes ?? '',
			amount: expense?.amount ?? 0,
			currency: expense?.currency ?? lastCurrency.get(),
			category: expense?.category ?? 'Other',
			paidByMemberId: expense?.paidByMemberId ?? currentUser.hashedId,
			paidOn: expense ? dayjs(expense.paidOn) : dayjs(),
		},
		onSubmit() {
			setActiveStep(activeStep + 1);
		},
	});

	const symbol = currencySymbol(
		useStore(detailsForm.store, (state) => state.values.currency),
	);
	const symbolAdornment = symbol
		? {
				startAdornment: (
					<InputAdornment position="start">{symbol}</InputAdornment>
				),
			}
		: {};

	const splitsForm = useMuiForm({
		validators: {
			onSubmit: z.object({
				splits: z.array(
					z.object({
						name: z.string(),
						memberId: z.string(),
						amount: z.number(),
					}),
				),
			}),
		},
		defaultValues: {
			splits: members.map(({ id, name }) => ({
				name,
				memberId: id,
				amount: splitAmountByMemberId.get(id) ?? 0,
			})),
		},
		async onSubmit({ value }) {
			const nextExpenseId = expenseId || idHelper.generate();
			group.setRow('expenses', nextExpenseId, {});

			if (!nextExpenseId) return;

			group.setRow('expenses', nextExpenseId, {
				...detailsForm.state.values,
				paidOn: detailsForm.state.values.paidOn.unix() * 1000,
				createdAt: expense?.createdAt ?? Date.now(),
				updatedAt: expenseId ? Date.now() : undefined,
			});

			const { currency } = detailsForm.state.values;
			if (currency && currency !== expense?.currency) {
				lastCurrency.set(currency);
			}

			if (expenseId) {
				existingSplits.forEach((split) => {
					group.delRow('splits', split.id);
				});
			}

			value.splits
				.filter((s) => s.amount > 0)
				.forEach(({ memberId, amount }) => {
					group.setRow('splits', idHelper.generate(), {
						expenseId: nextExpenseId,
						memberId,
						amount,
					});
				});

			navigate({
				to: '/groups/$groupId',
				params: { groupId },
				replace: true,
			});
		},
	});

	const [equalSplit, setEqualSplit] = useState<{
		selectedIds: string[];
		originalSplits: typeof splitsForm.state.values.splits;
	} | null>(null);

	function sumSplitsAmount(splits: { amount: number }[]) {
		return roundToTwoDecimal(splits.reduce((sum, s) => sum + s.amount, 0));
	}

	function emptyMemberIds(splits: { memberId: string; amount: number }[]) {
		return splits
			.filter((split) => split.amount === 0)
			.map((split) => split.memberId);
	}

	function splitLeftoverBetween(selectedIds: string[]) {
		const originalSplits =
			equalSplit?.originalSplits ?? splitsForm.state.values.splits;
		const selectedSplits = originalSplits.filter((split) =>
			selectedIds.includes(split.memberId),
		);
		const leftoverCents = Math.round(
			(detailsForm.state.values.amount - sumSplitsAmount(originalSplits)) * 100,
		);
		const baseCents = Math.floor(leftoverCents / selectedSplits.length);
		const extraCents = leftoverCents % selectedSplits.length;

		splitsForm.setFieldValue(
			'splits',
			originalSplits.map((split) => {
				const index = selectedSplits.indexOf(split);
				return index === -1
					? split
					: {
							...split,
							amount: (baseCents + (index < extraCents ? 1 : 0)) / 100,
						};
			}),
		);
		setEqualSplit({ selectedIds, originalSplits });
	}

	function cancelEqualSplit() {
		if (equalSplit) {
			splitsForm.setFieldValue('splits', equalSplit.originalSplits);
		}
		setEqualSplit(null);
	}

	function clearSplits() {
		splitsForm.setFieldValue(
			'splits',
			splitsForm.state.values.splits.map((split) => ({ ...split, amount: 0 })),
		);
	}

	const selectableIds = emptyMemberIds(equalSplit?.originalSplits ?? []);

	return (
		<AuthenticatedLayout title={groupName}>
			{equalSplit ? (
				<Toolbar
					variant="dense"
					disableGutters
					className="sticky top-0 z-10 -mb-12 shrink-0 bg-secondary px-3 text-secondary-contrast"
				>
					<FormControlLabel
						label="Select all"
						className="mr-auto"
						control={
							<Checkbox
								className="text-inherit"
								checked={equalSplit.selectedIds.length === selectableIds.length}
								indeterminate={
									equalSplit.selectedIds.length > 0 &&
									equalSplit.selectedIds.length < selectableIds.length
								}
								onChange={(e) =>
									splitLeftoverBetween(e.target.checked ? selectableIds : [])
								}
							/>
						}
					/>
					<Button
						color="inherit"
						className="font-normal"
						onClick={cancelEqualSplit}
					>
						Cancel
					</Button>
					<Button
						color="inherit"
						className="font-bold disabled:text-inherit disabled:opacity-40"
						disabled={!equalSplit.selectedIds.length}
						onClick={() => setEqualSplit(null)}
					>
						Apply
					</Button>
				</Toolbar>
			) : null}
			<StepperView {...stepperProps} className="p-3">
				{activeStep === 0 ? (
					<form
						className="flex flex-1 flex-col gap-4"
						onSubmit={(e) => {
							e.preventDefault();
							detailsForm.handleSubmit();
						}}
					>
						<detailsForm.AppField name="notes">
							{(field) => (
								<field.TextField
									label="Title"
									placeholder="e.g. Dinner, taxi to airport"
								/>
							)}
						</detailsForm.AppField>
						<detailsForm.AppField name="amount">
							{(field) => (
								<field.CurrencyField
									label="Total"
									slotProps={{ input: symbolAdornment }}
								/>
							)}
						</detailsForm.AppField>
						<detailsForm.AppField name="currency">
							{(field) => <field.CurrencyPickerField label="Currency" />}
						</detailsForm.AppField>
						<detailsForm.AppField name="category">
							{(field) => (
								<field.SelectField
									options={categories.map(({ name, emoji }) => ({
										label: `${emoji} ${name}`,
										value: name,
									}))}
									label="Category"
								/>
							)}
						</detailsForm.AppField>
						<detailsForm.AppField name="paidByMemberId">
							{(field) => (
								<field.SelectField
									options={members.map(({ name, id }) => ({
										label: (
											<MemberName
												name={name}
												isYou={id === currentUser.hashedId}
											/>
										),
										value: id,
									}))}
									label="Paid by"
								/>
							)}
						</detailsForm.AppField>
						<detailsForm.AppField name="paidOn">
							{(field) => (
								<field.DateField
									label="Paid on"
									format="ddd, D MMM YY"
									disableFuture
								/>
							)}
						</detailsForm.AppField>
						<StepNavigations>
							<LinkButton
								to="/groups/$groupId"
								params={{ groupId }}
								color="inherit"
							>
								Cancel
							</LinkButton>
							<detailsForm.AppForm>
								<detailsForm.Subscribe
									selector={(state) => state.values.amount}
								>
									{(amount) => (
										<detailsForm.SubmitButton disabled={amount === 0}>
											Next
										</detailsForm.SubmitButton>
									)}
								</detailsForm.Subscribe>
							</detailsForm.AppForm>
						</StepNavigations>
					</form>
				) : (
					<form
						className="flex flex-1 flex-col gap-4"
						onSubmit={(e) => {
							e.preventDefault();
							if (!equalSplit) splitsForm.handleSubmit();
						}}
					>
						<splitsForm.AppField name="splits" mode="array">
							{(field) => {
								return (
									<table>
										<tbody>
											<tr className="opacity-60">
												<td>Total</td>
												<td className="pl-4">
													<TextField
														fullWidth
														disabled
														variant="standard"
														slotProps={{ input: symbolAdornment }}
														value={formatDecimal(
															detailsForm.store.state.values.amount,
														)}
													/>
												</td>
											</tr>
											{field.state.value.map(({ memberId, name }, i) => {
												const label = (
													<MemberName
														name={name}
														isYou={memberId === currentUser.hashedId}
													/>
												);
												return (
													<tr key={memberId}>
														<td>
															{equalSplit ? (
																<FormControlLabel
																	label={label}
																	className="mr-0"
																	disabled={!selectableIds.includes(memberId)}
																	control={
																		<Checkbox
																			color="secondary"
																			checked={equalSplit.selectedIds.includes(
																				memberId,
																			)}
																			onChange={(e) =>
																				splitLeftoverBetween(
																					e.target.checked
																						? [
																								...equalSplit.selectedIds,
																								memberId,
																							]
																						: equalSplit.selectedIds.filter(
																								(id) => id !== memberId,
																							),
																				)
																			}
																		/>
																	}
																/>
															) : (
																label
															)}
														</td>
														<td className="pl-4">
															<splitsForm.AppField name={`splits[${i}].amount`}>
																{(subField) => (
																	<subField.CurrencyField
																		fullWidth
																		variant="standard"
																		margin="dense"
																		disabled={!!equalSplit}
																		slotProps={{
																			input: symbolAdornment,
																			htmlInput: {
																				'aria-label': name,
																				className:
																					equalSplit?.selectedIds.includes(
																						memberId,
																					)
																						? 'text-secondary [-webkit-text-fill-color:currentColor]'
																						: undefined,
																			},
																		}}
																	/>
																)}
															</splitsForm.AppField>
														</td>
													</tr>
												);
											})}
											<splitsForm.Subscribe
												selector={(state) => state.values.splits}
											>
												{(splits) => {
													const splitSum = sumSplitsAmount(splits);
													const isError =
														splitSum !== detailsForm.store.state.values.amount;

													return (
														<tr className="opacity-60">
															<td
																className={
																	isError ? 'text-error' : 'text-success'
																}
															>
																Leftover
															</td>
															<td className="pl-4">
																<TextField
																	fullWidth
																	disabled
																	variant="standard"
																	margin="dense"
																	slotProps={{ input: symbolAdornment }}
																	value={formatDecimal(
																		detailsForm.store.state.values.amount -
																			splitSum,
																	)}
																	error={isError}
																/>
															</td>
														</tr>
													);
												}}
											</splitsForm.Subscribe>
										</tbody>
									</table>
								);
							}}
						</splitsForm.AppField>
						<splitsForm.Subscribe selector={(state) => state.values.splits}>
							{(splits) => {
								const sumSplit = sumSplitsAmount(splits);

								return equalSplit ? null : (
									<>
										<Button
											variant="outlined"
											color="secondary"
											disabled={
												sumSplit >= detailsForm.store.state.values.amount ||
												!emptyMemberIds(splits).length
											}
											onClick={() =>
												splitLeftoverBetween(emptyMemberIds(splits))
											}
										>
											Split leftover equally between…
										</Button>
										<Button
											color="inherit"
											disabled={splits.every((split) => split.amount === 0)}
											onClick={clearSplits}
										>
											Reset
										</Button>
										<StepNavigations>
											<Button
												onClick={() => setActiveStep(activeStep - 1)}
												color="inherit"
											>
												Back
											</Button>
											<splitsForm.AppForm>
												<splitsForm.SubmitButton
													disabled={
														sumSplit !== detailsForm.store.state.values.amount
													}
												>
													{expenseId ? 'Update' : 'Add'}
												</splitsForm.SubmitButton>
											</splitsForm.AppForm>
										</StepNavigations>
									</>
								);
							}}
						</splitsForm.Subscribe>
					</form>
				)}
			</StepperView>
		</AuthenticatedLayout>
	);
}
