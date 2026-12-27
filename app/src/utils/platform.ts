export function isStandalone() {
	return (
		window.matchMedia('(display-mode: standalone)').matches ||
		(navigator as { standalone?: boolean }).standalone === true
	);
}

export function isIos() {
	const ua = navigator.userAgent;
	return (
		/iPhone|iPad|iPod/.test(ua) ||
		(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
	);
}

export function isInAppBrowser() {
	const ua = navigator.userAgent;
	return (
		/FBAN|FBAV|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|Twitter/i.test(
			ua,
		) ||
		// Android WebViews carry a wv token, iOS ones drop the Safari token
		/; wv\)/.test(ua) ||
		(isIos() && !/Safari\//.test(ua))
	);
}
