import { CircularProgress, Typography } from '@mui/material';

import type { GroupStore } from '../../stores/group';

interface PeerSyncStatusProps {
	group: GroupStore;
	aloneLabel?: string;
}

/** Syncs the group with online peers for as long as it is mounted */
export function PeerSyncStatus({
	group,
	aloneLabel = 'Only you online',
}: PeerSyncStatusProps) {
	const { onlinePeerCount, isSyncing } = group.usePeerSync();
	const others = `${onlinePeerCount - 1} ${onlinePeerCount === 2 ? 'other' : 'others'}`;

	return (
		<div className="flex items-center gap-2">
			{isSyncing && onlinePeerCount > 1 ? (
				<CircularProgress size={8} className="text-success" />
			) : (
				<div
					className={`size-2 shrink-0 rounded-full ${
						onlinePeerCount === 0
							? 'bg-error'
							: onlinePeerCount === 1
								? 'bg-warning'
								: 'bg-success'
					}`}
				>
					<div className="size-2 animate-ping rounded-full bg-inherit"></div>
				</div>
			)}
			<Typography variant="caption" color="textSecondary">
				{onlinePeerCount === 0
					? 'Offline, will sync later'
					: onlinePeerCount === 1
						? aloneLabel
						: isSyncing
							? `Syncing with ${others}`
							: `${others} online`}
			</Typography>
		</div>
	);
}
