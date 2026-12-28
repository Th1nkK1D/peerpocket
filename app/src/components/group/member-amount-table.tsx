import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableRow,
} from '@mui/material';
import type { ComponentProps } from 'react';

import { formatAmount } from '../../utils/currency';
import { type Amount, sortByName, totalAmounts } from '../../utils/summary';
import { MemberName } from './member-name';

interface MemberAmountTableProps {
	currentUserKey?: string;
	items: {
		key: string;
		name?: string;
		amounts: Amount[];
	}[];
}

export function MemberAmountTable({
	currentUserKey,
	items,
}: MemberAmountTableProps) {
	return (
		<Table>
			<TableHead>
				<TableRow>
					<TableCellDensed>Member</TableCellDensed>
					<TableCellDensed align="right">Amount</TableCellDensed>
				</TableRow>
			</TableHead>
			<TableBody>
				{sortByName(items).map((item) => (
					<TableRow key={item.key}>
						<TableCellDensed>
							<MemberName
								name={item.name}
								isYou={currentUserKey === item.key}
							/>
						</TableCellDensed>
						<TableCellDensed
							align="right"
							className={currentUserKey === item.key ? 'text-secondary' : ''}
						>
							<AmountLines amounts={item.amounts} />
						</TableCellDensed>
					</TableRow>
				))}
				<TableRow className="italic [&>td]:border-0">
					<TableCellDensed className="text-text-secondary">
						Total
					</TableCellDensed>
					<TableCellDensed align="right" className="text-text-secondary">
						<AmountLines amounts={totalAmounts(items)} />
					</TableCellDensed>
				</TableRow>
			</TableBody>
		</Table>
	);
}

export function AmountLines({ amounts }: { amounts: Amount[] }) {
	return amounts.map(({ currency, amount }) => (
		<div key={currency}>{formatAmount(amount, currency)}</div>
	));
}

function TableCellDensed({
	className = '',
	...props
}: ComponentProps<typeof TableCell>) {
	return (
		<TableCell
			className={`px-0 py-3 align-top text-[1rem] ${className}`}
			{...props}
		/>
	);
}
