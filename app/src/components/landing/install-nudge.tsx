import {
	AddBoxOutlined,
	ContentCopyOutlined,
	InstallMobileOutlined,
	IosShare,
} from '@mui/icons-material';
import { Alert, AlertTitle, Button, Snackbar, TextField } from '@mui/material';
import { useState } from 'react';

import { useInstallPrompt } from '../../hooks/install-prompt';
import { isInAppBrowser, isIos, isStandalone } from '../../utils/platform';

interface InstallNudgeProps {
	hasInvite: boolean;
}

export function InstallNudge({ hasInvite }: InstallNudgeProps) {
	const { canPrompt, isInstalled, install } = useInstallPrompt();

	if (isStandalone()) return null;

	const ios = isIos();

	return (
		<Alert
			data-testid="install-nudge"
			severity={isInstalled ? 'success' : 'warning'}
			className="w-full max-w-sm [&_p]:typography-body2"
		>
			{isInstalled ? (
				<>
					<AlertTitle>PeerPocket is installed</AlertTitle>
					<div className="flex flex-col gap-2">
						<p>
							Open it from your home screen, where the browser won't clear your
							data.
						</p>
						<p>
							Your data is only on this device, so keep a backup with Export
							data.
						</p>
					</div>
				</>
			) : (
				<>
					<AlertTitle>Install PeerPocket before you start</AlertTitle>
					<div className="flex flex-col gap-2">
						<p>
							Your data is only on this device, and your browser can wipe it
							anytime.
						</p>
						{ios && (
							<p>
								Data created in the browser won't carry over, so set up in the
								app.
							</p>
						)}
						<InstallAction
							ios={ios}
							canPrompt={canPrompt}
							onInstall={install}
						/>
						{!canPrompt && (
							<p>Already installed? Open it from your home screen.</p>
						)}
					</div>
				</>
			)}
			{hasInvite && (
				<p className="mt-2">
					Your invitation won't carry over. In the app, tap Join to scan or
					paste it again.
				</p>
			)}
		</Alert>
	);
}

interface OpenInBrowserActionProps {
	ios: boolean;
}

function OpenInBrowserAction({ ios }: OpenInBrowserActionProps) {
	const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>(
		'idle',
	);

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(window.location.href);
			setCopyStatus('copied');
		} catch {
			setCopyStatus('failed');
		}
	}

	return (
		<>
			<p>
				This browser can't install apps. Use its menu to open this page in{' '}
				{ios ? 'Safari' : 'Chrome'}, or copy the link.
			</p>
			{copyStatus === 'failed' ? (
				<TextField
					label="Copy this link"
					value={window.location.href}
					size="small"
					fullWidth
					slotProps={{ htmlInput: { readOnly: true } }}
					onFocus={(e) => e.target.select()}
				/>
			) : (
				<Button
					variant="outlined"
					color="inherit"
					startIcon={<ContentCopyOutlined />}
					onClick={copyLink}
				>
					Copy link
				</Button>
			)}
			<Snackbar
				open={copyStatus === 'copied'}
				autoHideDuration={4000}
				onClose={() => setCopyStatus('idle')}
				message="Link copied"
			/>
		</>
	);
}

interface InstallActionProps {
	ios: boolean;
	canPrompt: boolean;
	onInstall: () => void;
}

function InstallAction({ ios, canPrompt, onInstall }: InstallActionProps) {
	if (isInAppBrowser()) {
		return <OpenInBrowserAction ios={ios} />;
	}

	if (canPrompt) {
		return (
			<Button
				variant="contained"
				startIcon={<InstallMobileOutlined />}
				onClick={onInstall}
			>
				Install app
			</Button>
		);
	}

	if (ios) {
		return (
			<ol className="list-decimal pl-5">
				<li>
					Tap Share <IosShare fontSize="inherit" />
				</li>
				<li>
					Choose Add to Home Screen <AddBoxOutlined fontSize="inherit" />
				</li>
				<li>Open PeerPocket from your home screen</li>
			</ol>
		);
	}

	return (
		<p>
			Look in your browser menu for "Install app", "Add to Home screen" or "Add
			to Dock".
		</p>
	);
}
