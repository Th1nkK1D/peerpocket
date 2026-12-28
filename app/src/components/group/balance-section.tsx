import {
	ArrowForward,
	ExpandMore,
	UnfoldLess,
	UnfoldMore,
} from '@mui/icons-material';
import {
	Accordion,
	AccordionDetails,
	AccordionSummary,
	IconButton,
	Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import { useId, useState } from 'react';

import { categoryNameEmojiMap } from '../../constants/expense';
import { formatAmount } from '../../utils/currency';
import { formatRelativeDay } from '../../utils/format';
import { type MemberBalance, totalAmounts } from '../../utils/summary';
import { AmountLines } from './member-amount-table';
import { MemberName } from './member-name';

interface BalanceSectionProps {
	label: string;
	items: MemberBalance[];
	currentUserId?: string;
	isStatic?: boolean;
	showDetails?: boolean;
	hideTotal?: boolean;
}

export function BalanceSection({
	label,
	items,
	currentUserId,
	isStatic = false,
	showDetails = false,
	hideTotal = false,
}: BalanceSectionProps) {
	const id = useId();
	const [openKeys, setOpenKeys] = useState<string[]>([]);
	const allOpen = items.every((item) => openKeys.includes(item.key));

	return (
		<div className="-mx-3">
			<div className="flex min-h-10 items-center justify-between border-b border-action-disabled px-3">
				<Typography component="h2" className="font-grandstander">
					{label}
				</Typography>
				{items.length && !isStatic ? (
					<IconButton
						size="small"
						edge="end"
						aria-label={allOpen ? 'Collapse all' : 'Expand all'}
						onClick={() =>
							setOpenKeys(allOpen ? [] : items.map((item) => item.key))
						}
					>
						{allOpen ? (
							<UnfoldLess fontSize="small" />
						) : (
							<UnfoldMore fontSize="small" />
						)}
					</IconButton>
				) : null}
			</div>
			{items.map((item) => {
				const row = (
					<>
						{/* flex-1 leaves slack: at its exact width, this wraps in the summary image */}
						<div className="flex flex-1 flex-wrap items-center gap-1">
							<MemberName
								name={item.name}
								isYou={item.memberId === currentUserId}
							/>
							{item.creditor ? (
								<>
									<ArrowForward
										titleAccess="needs to pay"
										color="action"
										className="text-base"
									/>
									<MemberName
										name={item.creditor.name}
										isYou={item.creditor.id === currentUserId}
									/>
								</>
							) : null}
						</div>
						<div className="text-right">
							<AmountLines amounts={item.amounts} />
						</div>
					</>
				);

				const details = (
					<ul className="flex flex-col gap-2">
						{item.transactions.map((transaction) => (
							<li key={transaction.id} className="flex gap-1">
								<div className="flex min-w-0 flex-1 flex-row gap-1">
									<Typography variant="body2" className="break-words">
										{categoryNameEmojiMap.get(transaction.category)}{' '}
										{transaction.notes || transaction.category}
									</Typography>
									<Typography variant="caption" color="textSecondary">
										-{' '}
										{isStatic
											? dayjs(transaction.paidOn).format('ddd, D MMM YYYY')
											: formatRelativeDay(transaction.paidOn, {
													weekday: true,
												})}
									</Typography>
								</div>
								<Typography variant="body2">
									{formatAmount(transaction.amount, transaction.currency)}
								</Typography>
							</li>
						))}
					</ul>
				);

				return isStatic ? (
					<div
						key={item.key}
						className="flex flex-col gap-3 border-b border-divider p-3"
					>
						<div className="flex justify-between gap-2">{row}</div>
						{showDetails ? details : null}
					</div>
				) : (
					<Accordion
						key={item.key}
						expanded={openKeys.includes(item.key)}
						onChange={(_, expanded) =>
							setOpenKeys(
								expanded
									? [...openKeys, item.key]
									: openKeys.filter((key) => key !== item.key),
							)
						}
						disableGutters
						square
						elevation={0}
						className="border-b border-divider bg-transparent before:hidden"
						slotProps={{ transition: { unmountOnExit: true } }}
					>
						<AccordionSummary
							id={`${id}-${item.key}`}
							aria-controls={`${id}-${item.key}-splits`}
							expandIcon={<ExpandMore fontSize="small" />}
							className="flex-row-reverse gap-1 px-3 hover:bg-action-hover"
							classes={{ content: 'justify-between gap-2 text-[1rem]' }}
						>
							{row}
						</AccordionSummary>
						<AccordionDetails className="px-3 pt-0 pb-3">
							{details}
						</AccordionDetails>
					</Accordion>
				);
			})}
			{!items.length ? (
				<Typography
					variant="body2"
					color="textSecondary"
					className="p-3 italic"
				>
					No one
				</Typography>
			) : hideTotal ? null : (
				<div className="flex justify-between gap-2 p-3 text-text-secondary italic">
					<div>Total</div>
					<div className="text-right">
						<AmountLines amounts={totalAmounts(items)} />
					</div>
				</div>
			)}
		</div>
	);
}
