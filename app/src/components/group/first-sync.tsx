import { HandshakeOutlined, PersonOutlineOutlined } from '@mui/icons-material';
import {
	Avatar,
	Button,
	CircularProgress,
	FormControlLabel,
	Radio,
	RadioGroup,
	Typography,
} from '@mui/material';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';

import { ensureSelfMember, type GroupStore } from '../../stores/group';
import { claimPlaceholder } from '../../stores/placeholder';
import type { UserStore } from '../../stores/user';
import { sortByName } from '../../utils/summary';

const MIN_WAITING_MS = 2000;

interface FirstSyncProps {
	user: UserStore;
	group: GroupStore;
	groupId: string;
	groupName: string;
}

export function FirstSync({ user, group, groupId, groupName }: FirstSyncProps) {
	const navigate = useNavigate();
	const hashedId = user.getValue('hashedId') as string;
	const { onlinePeerCount } = group.usePeerSync();
	const members = group.useTableRows('members', sortByName);
	const [hasWaitedMinimum, setHasWaitedMinimum] = useState(false);
	const [selectedId, setSelectedId] = useState('');

	useEffect(() => {
		const timeout = setTimeout(() => setHasWaitedMinimum(true), MIN_WAITING_MS);
		return () => clearTimeout(timeout);
	}, []);

	const enterGroup = useCallback(() => {
		navigate({
			to: '/groups/$groupId',
			params: { groupId },
			replace: true,
			viewTransition: true,
		});
	}, [navigate, groupId]);

	const isSynced = hasWaitedMinimum && members.length > 0;
	const placeholders = members.filter((member) => member.isPlaceholder);
	const selected = placeholders.find((member) => member.id === selectedId);
	const canClaim =
		placeholders.length > 0 && !members.some(({ id }) => id === hashedId);
	const isDone = isSynced && !canClaim;
	const isOffline =
		hasWaitedMinimum && onlinePeerCount === 0 && members.length === 0;

	useEffect(() => {
		if (isDone) enterGroup();
	}, [isDone, enterGroup]);

	function claimSelected() {
		if (!selected) return;
		ensureSelfMember(group, user, groupId);
		claimPlaceholder(group, selected.id, hashedId);
	}

	if (isSynced && canClaim) {
		return (
			<div className="m-auto flex w-full flex-col gap-6 px-4 py-6">
				<div className="text-center">
					<Typography variant="h6" component="h1">
						Are you one of these people?
					</Typography>
					<Typography variant="body2" color="textSecondary">
						Friends may have added you to {groupName} already. Pick your name
						and their expenses become yours. This can't be undone.
					</Typography>
				</div>
				<RadioGroup
					aria-label="Your name in the group"
					value={selectedId}
					onChange={(e) => setSelectedId(e.target.value)}
				>
					{placeholders.map(({ id, name }) => (
						<FormControlLabel
							key={id}
							value={id}
							control={<Radio />}
							labelPlacement="start"
							className="mx-0 py-2"
							slotProps={{ typography: { className: 'min-w-0 flex-1' } }}
							label={
								<span className="flex items-center gap-4">
									<Avatar>
										<PersonOutlineOutlined />
									</Avatar>
									<span className="min-w-0 break-words typography-body1">
										{name}
									</span>
								</span>
							}
						/>
					))}
				</RadioGroup>
				<div className="flex flex-col gap-2">
					<Button
						variant="contained"
						disabled={!selected}
						onClick={claimSelected}
					>
						{selected ? `I'm ${selected.name}` : 'Pick your name'}
					</Button>
					<Button onClick={enterGroup}>
						Not listed, join as {user.getValue('name') as string}
					</Button>
				</div>
			</div>
		);
	}

	return (
		<div className="m-auto flex w-full flex-col items-center gap-8 px-4 py-6">
			<div className="relative">
				<Avatar className="size-16 bg-secondary">
					<HandshakeOutlined className="size-8" />
				</Avatar>
				<CircularProgress
					size={80}
					thickness={2}
					color="secondary"
					aria-label="Syncing"
					className="absolute -top-2 -left-2"
				/>
			</div>
			<div className="flex flex-col items-center gap-2 text-center">
				<div>
					<Typography variant="subtitle1" color="textSecondary" role="status">
						{members.length > 0
							? 'Syncing with your friends'
							: isOffline
								? "You're offline"
								: 'Waiting for the first sync'}
					</Typography>
					<Typography variant="h6" component="h1">
						{groupName}
					</Typography>
				</div>
				<Typography
					variant="caption"
					color="textSecondary"
					className="max-w-64"
				>
					{isOffline
						? 'The group will sync once you and a friend are both online.'
						: 'A friend must have this group open to sync it with you.'}
				</Typography>
			</div>
			<Button onClick={enterGroup}>Skip for now</Button>
		</div>
	);
}
