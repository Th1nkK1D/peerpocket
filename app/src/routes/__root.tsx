import { CssBaseline } from '@mui/material';
import {
	blueGrey,
	deepOrange,
	deepPurple,
	grey,
	indigo,
	orange,
} from '@mui/material/colors';
import GlobalStyles from '@mui/material/GlobalStyles';
import {
	createTheme,
	StyledEngineProvider,
	ThemeProvider,
	useColorScheme,
} from '@mui/material/styles';
import {
	ClientOnly,
	createRootRoute,
	HeadContent,
	Outlet,
	Scripts,
	useLocation,
} from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import '@fontsource-variable/grandstander';

import '@fontsource/roboto/latin-300.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import '../index.css';
import PwaCachePrompt from '../components/pwa-cache-prompt';

const primaryColor = { light: indigo[300], dark: deepPurple[200] };

const theme = createTheme({
	colorSchemes: {
		light: {
			palette: {
				primary: {
					main: primaryColor.light,
				},
				secondary: {
					main: deepOrange[400],
				},
				background: {
					default: blueGrey[50],
					paper: grey[50],
				},
			},
		},
		dark: {
			palette: {
				primary: {
					main: primaryColor.dark,
				},
				secondary: {
					main: orange[300],
				},
			},
		},
	},
	cssVariables: {
		colorSchemeSelector: 'class',
	},

	shape: {
		borderRadius: 12,
	},
	components: {
		MuiAppBar: {
			defaultProps: {
				enableColorOnDark: true,
			},
			styleOverrides: {
				root: ({ theme }) =>
					theme.applyStyles('dark', {
						boxShadow: '0 4px 12px rgba(0, 0, 0, 0.7)',
					}),
			},
		},
		MuiButton: {
			styleOverrides: {
				root: {
					borderRadius: 24,
					textTransform: 'none',
				},
			},
		},
	},
});

const SITE_URL = 'https://peerpocket.app';
const OG_IMAGE = `${SITE_URL}/og.png`;
const TITLE = 'PeerPocket - Your peer-to-peer expense tracker';
const DESCRIPTION =
	'A peer-to-peer expense tracker where your data stays yours';
const OG_IMAGE_ALT =
	'A cat paw and a dog paw passing a coin over a paper receipt, with the PeerPocket name behind';

export const Route = createRootRoute({
	ssr: true,
	head: () => ({
		meta: [
			{ charSet: 'UTF-8' },
			{ name: 'viewport', content: 'initial-scale=1, width=device-width' },
			{ title: TITLE },
			{ name: 'description', content: DESCRIPTION },
			{ name: 'theme-color', content: '#000000' },
			{ property: 'og:type', content: 'website' },
			{ property: 'og:site_name', content: 'PeerPocket' },
			{ property: 'og:url', content: SITE_URL },
			{ property: 'og:title', content: TITLE },
			{ property: 'og:description', content: DESCRIPTION },
			{ property: 'og:image', content: OG_IMAGE },
			{ property: 'og:image:type', content: 'image/png' },
			{ property: 'og:image:width', content: '1200' },
			{ property: 'og:image:height', content: '630' },
			{ property: 'og:image:alt', content: OG_IMAGE_ALT },
			{ name: 'twitter:card', content: 'summary_large_image' },
			{ name: 'twitter:title', content: TITLE },
			{ name: 'twitter:description', content: DESCRIPTION },
			{ name: 'twitter:image', content: OG_IMAGE },
			{ name: 'twitter:image:alt', content: OG_IMAGE_ALT },
		],
		links: [
			{ rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
			{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
			{ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
			...(import.meta.env.PROD
				? [{ rel: 'manifest', href: '/manifest.webmanifest' }]
				: []),
		],
	}),
	shellComponent: RootDocument,
	component: RootComponent,
});

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<Scripts />
			</body>
		</html>
	);
}

function RootComponent() {
	const isLanding = useLocation({ select: ({ pathname }) => pathname === '/' });

	if (isLanding) return <Outlet />;

	// Server-rendered emotion styles get reordered on hydration, which breaks the CSS layer order
	return (
		<ClientOnly>
			<StyledEngineProvider enableCssLayer>
				<GlobalStyles styles="@layer theme, base, mui, components, utilities;" />

				<ThemeProvider theme={theme}>
					<CssBaseline />
					<MetaThemeColor />
					<PwaCachePrompt />
					<Outlet />
				</ThemeProvider>
			</StyledEngineProvider>
		</ClientOnly>
	);
}

function MetaThemeColor() {
	const { colorScheme } = useColorScheme();

	useEffect(() => {
		if (colorScheme) {
			document
				.querySelector('meta[name="theme-color"]')
				?.setAttribute('content', primaryColor[colorScheme]);
		}
	}, [colorScheme]);

	return null;
}
