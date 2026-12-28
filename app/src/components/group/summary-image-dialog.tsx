import {
	Alert,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	Switch,
	Typography,
} from '@mui/material';
import { QRCodeSVG } from 'qrcode.react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { SITE_URL } from '../../constants/site';
import { isIos, isStandalone } from '../../utils/platform';

interface SummaryImageDialogProps {
	fileName: string;
	alt: string;
	onClose: () => void;
	controls: ReactNode;
	/** Changes whenever `controls` change what `children` renders */
	contentKey: string;
	children: (showDetails: boolean) => ReactNode;
}

export function SummaryImageDialog({
	fileName,
	alt,
	onClose,
	controls,
	contentKey,
	children,
}: SummaryImageDialogProps) {
	const contentRef = useRef<HTMLDivElement>(null);
	const [showDetails, setShowDetails] = useState(false);
	const [image, setImage] = useState<{
		file: File;
		url: string;
		renderKey: string;
	} | null>(null);
	const [error, setError] = useState<string | null>(null);
	const renderKey = `${contentKey}:${showDetails}`;

	// Rendered before the user taps Share: Safari blocks sharing after slow work
	useEffect(() => {
		if (!contentRef.current) return;
		let cancelled = false;
		let url: string | undefined;
		setError(null);

		renderPng(contentRef.current, fileName).then(
			(file) => {
				if (cancelled) return;
				url = URL.createObjectURL(file);
				setImage({ file, url, renderKey });
			},
			() => !cancelled && setError("Couldn't create the image. Try again."),
		);

		return () => {
			cancelled = true;
			if (url) URL.revokeObjectURL(url);
		};
	}, [fileName, renderKey]);

	const isOutdated = image?.renderKey !== renderKey;
	const canShare = !!image && !!navigator.canShare?.({ files: [image.file] });
	// Downloads are unreliable in iOS home screen apps, whose share sheet can save images
	const canDownload = !!image && !(canShare && isIos() && isStandalone());

	function share(file: File) {
		setError(null);
		navigator.share({ files: [file] }).catch((reason: unknown) => {
			if (reason instanceof DOMException && reason.name === 'AbortError')
				return;
			setError("Couldn't share the image. Save it instead.");
		});
	}

	return (
		<>
			<div className="fixed top-0 left-full" aria-hidden inert>
				<div
					ref={contentRef}
					data-testid="summary-image"
					className="light flex w-100 flex-col bg-background-default p-3 text-text-primary"
				>
					{children(showDetails)}
					<div className="-mx-3 mt-3 flex items-center justify-between gap-3 border-t border-divider px-6 pt-3">
						<div>
							<Typography
								variant="h6"
								component="p"
								className="font-grandstander"
							>
								PeerPocket
							</Typography>
							<Typography variant="body2" color="textSecondary">
								{new URL(SITE_URL).host}
							</Typography>
						</div>
						<QRCodeSVG
							value={SITE_URL}
							size={52}
							bgColor="transparent"
							className="shrink-0"
						/>
					</div>
				</div>
			</div>

			<Dialog open onClose={onClose} fullWidth maxWidth="xs">
				<DialogTitle>Share summary image</DialogTitle>
				<DialogContent className="flex flex-col gap-2 !pt-2">
					{error ? <Alert severity="error">{error}</Alert> : null}
					{controls}
					<FormControlLabel
						className="mx-0 justify-between"
						labelPlacement="start"
						label="Include expense details"
						control={
							<Switch
								edge="end"
								checked={showDetails}
								onChange={(event) => setShowDetails(event.target.checked)}
							/>
						}
					/>
					{image ? (
						<img
							src={image.url}
							alt={alt}
							className={`w-full rounded-lg border border-divider ${isOutdated ? 'opacity-50' : ''}`}
						/>
					) : error ? null : (
						<CircularProgress
							aria-label="Creating image"
							className="mx-auto my-10"
						/>
					)}
				</DialogContent>
				<DialogActions>
					<Button color="inherit" onClick={onClose}>
						Close
					</Button>
					{canDownload ? (
						<Button
							component="a"
							href={image.url}
							download={fileName}
							disabled={isOutdated}
						>
							Download
						</Button>
					) : null}
					{canShare ? (
						<Button onClick={() => share(image.file)} disabled={isOutdated}>
							Share
						</Button>
					) : null}
				</DialogActions>
			</Dialog>
		</>
	);
}

async function renderPng(node: HTMLElement, fileName: string) {
	const [{ domToBlob }] = await Promise.all([
		import('modern-screenshot'),
		document.fonts.ready,
	]);
	const blob = await domToBlob(node, {
		scale: 3,
		// Keeps a very tall image under the 16.7 million pixels iOS allows in a canvas
		maximumCanvasSize: 13_900,
	});
	return new File([blob], fileName, { type: 'image/png' });
}
