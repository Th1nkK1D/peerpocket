import { Typography } from '@mui/material';

interface MemberNameProps {
	name?: string;
	isYou: boolean;
}

export function MemberName({ name, isYou }: MemberNameProps) {
	return (
		<Typography component="span" variant="inherit">
			{name}
			{isYou ? (
				<Typography component="span" variant="inherit" color="textDisabled">
					{' (you)'}
				</Typography>
			) : null}
		</Typography>
	);
}
