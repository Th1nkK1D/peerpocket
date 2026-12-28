import { ContentCopyOutlined } from '@mui/icons-material';
import {
	Box,
	IconButton,
	InputAdornment,
	Snackbar,
	TextField,
	Typography,
} from '@mui/material';
import { QRCodeCanvas } from 'qrcode.react';
import { type PropsWithChildren, useMemo, useState } from 'react';

import { createInviteLink } from '../../utils/group-link';

interface GroupSharingProps {
	id: string;
	name: string;
}

export function GroupSharing({
	id,
	name,
	children,
}: PropsWithChildren<GroupSharingProps>) {
	const [isCopied, setIsCopied] = useState(false);

	const sharedLink = useMemo(() => createInviteLink({ id, name }), [id, name]);

	function copyLinkToClipboard() {
		navigator.clipboard.writeText(sharedLink);
		setIsCopied(true);
	}

	return (
		<div className="flex flex-col gap-3 text-center">
			<Typography variant="body2" color="textSecondary">
				Share this QR code or link with friends.
			</Typography>
			<Box className="flex flex-col items-center gap-3">
				<QRCodeCanvas
					value={sharedLink}
					size={180}
					includeMargin
					className="rounded-xl bg-white"
				/>
			</Box>
			<TextField
				fullWidth
				value={sharedLink}
				aria-readonly
				slotProps={{
					input: {
						endAdornment: (
							<InputAdornment position="end">
								<IconButton
									aria-label="Copy link"
									onClick={copyLinkToClipboard}
									edge="end"
								>
									<ContentCopyOutlined />
								</IconButton>
							</InputAdornment>
						),
					},
				}}
			/>
			<div className="flex flex-col items-center gap-1">
				<Typography variant="caption" color="textSecondary">
					Keep this group open until your friends have joined.
				</Typography>
				{children}
			</div>
			<Snackbar
				open={isCopied}
				autoHideDuration={4000}
				onClose={() => setIsCopied(false)}
				message="Link copied"
			/>
		</div>
	);
}
