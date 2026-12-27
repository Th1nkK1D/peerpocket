import { Download } from '@mui/icons-material';
import {
	Alert,
	Button,
	Dialog,
	DialogActions,
	DialogContent,
	DialogContentText,
	DialogTitle,
} from '@mui/material';

import {
	downloadJson,
	type ExportData,
	generateFilename,
} from '../../utils/export';

interface SaveIdentityDialogProps {
	open: boolean;
	userData: { id: string; hashedId: string; name: string } | null;
	onSave: () => void;
	onSkip: () => void;
}

export function SaveIdentityDialog({
	open,
	userData,
	onSave,
	onSkip,
}: SaveIdentityDialogProps) {
	function handleDownload() {
		if (!userData) return;

		const data: ExportData = {
			exportedAt: new Date().toISOString(),
			user: userData,
		};

		const fileName = generateFilename(userData.name, 'identity');
		downloadJson(data, fileName);
		onSave();
	}

	return (
		<Dialog open={open} onClose={onSkip} fullWidth maxWidth="sm">
			<DialogTitle>Save Your Identity</DialogTitle>
			<DialogContent>
				<DialogContentText component="div">
					<div className="flex flex-col gap-4">
						<div>
							If you lose this device, this file lets you log back in as you.
						</div>
						<Alert severity="info">
							Group data isn't included. You'll need an invite to get it back.
						</Alert>
					</div>
				</DialogContentText>
			</DialogContent>
			<DialogActions>
				<Button onClick={onSkip}>Skip</Button>
				<Button
					onClick={handleDownload}
					variant="contained"
					startIcon={<Download />}
				>
					Save Identity
				</Button>
			</DialogActions>
		</Dialog>
	);
}
