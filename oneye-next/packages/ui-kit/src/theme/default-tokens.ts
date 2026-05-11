import { DesignTokens } from '@oneye/contracts';

export const defaultTokens: DesignTokens = {
	schemaVersion: '1.0.0',
	themeId: 'onyx-light',
	colors: {
		surface: {
			base: '#f7f8fa',
			muted: '#eceff3',
			subtle: '#dde3ea',
			contrast: '#121417',
		},
		text: {
			base: '#121417',
			muted: '#2e3743',
			subtle: '#5f6b7a',
			contrast: '#ffffff',
		},
		accent: {
			base: '#ffffff',
			muted: '#f2f2f2',
			subtle: '#e4e4e4',
			contrast: '#111111',
		},
		danger: {
			base: '#c0392b',
			muted: '#d35445',
			subtle: '#eb8f84',
			contrast: '#ffffff',
		},
		success: {
			base: '#2e7d32',
			muted: '#3d9741',
			subtle: '#88cb8b',
			contrast: '#ffffff',
		},
		warning: {
			base: '#f39c12',
			muted: '#f5a623',
			subtle: '#f8d7a1',
			contrast: '#ffffff',
		},
		info: {
			base: '#8a939d',
			muted: '#aab2ba',
			subtle: '#d2d7dd',
			contrast: '#ffffff',
		},
		disabled: {
			base: '#647181',
			muted: '#7c8896',
			subtle: '#9aa5b1',
			contrast: '#d7dee6',
		},
		focus: {
			base: '#111111',
			ring: 'rgba(0, 0, 0, 0.22)',
		},
	},
	typography: {
		fontFamilySans: "'IBM Plex Sans', 'Segoe UI', sans-serif",
		fontFamilyMono: "'IBM Plex Mono', 'Consolas', monospace",
		scaleBase: 16,
		fontWeightLight: 300,
		fontWeightRegular: 400,
		fontWeightMedium: 500,
		fontWeightSemibold: 600,
		fontWeightBold: 700,
		lineHeightTight: 1.25,
		lineHeightNormal: 1.5,
		lineHeightLoose: 1.75,
		letterSpacingTight: '-0.04em',
		letterSpacingNormal: '0em',
		letterSpacingWide: '0.04em',
	},
	spacing: {
		unit: 8,
		// Spacing scale: 4px, 8px, 12px, 16px, 24px, 32px, 48px, 64px
		xs: '0.25rem',   // 4px
		sm: '0.5rem',    // 8px
		md: '0.75rem',   // 12px
		lg: '1rem',      // 16px
		xl: '1.5rem',    // 24px
		xxl: '2rem',     // 32px
		xxxl: '3rem',    // 48px
		// Border radius
		radiusXs: '2px',
		radiusSm: '4px',
		radiusMd: '8px',
		radiusLg: '12px',
		radiusXl: '16px',
		radiusFull: '9999px',
	},
	shadow: {
		none: 'none',
		xs: '0 1px 2px rgba(10, 20, 35, 0.05)',
		sm: '0 1px 3px rgba(10, 20, 35, 0.1)',
		md: '0 4px 6px rgba(10, 20, 35, 0.1)',
		lg: '0 10px 15px rgba(10, 20, 35, 0.15)',
		xl: '0 20px 25px rgba(10, 20, 35, 0.15)',
		inner: 'inset 0 2px 4px rgba(0, 0, 0, 0.05)',
		focus: '0 0 0 3px rgba(0, 0, 0, 0.16)',
	},
	border: {
		widthThin: '1px',
		widthRegular: '2px',
		widthThick: '3px',
		colorDefault: '#d8dde5',
		colorMuted: '#e7ebf0',
		colorFocus: '#111111',
	},
	motion: {
		durationFast: '120ms',
		durationNormal: '220ms',
		durationSlow: '360ms',
		durationVSlow: '500ms',
		easingStandard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
		easingIn: 'cubic-bezier(0.4, 0, 1, 1)',
		easingOut: 'cubic-bezier(0, 0, 0.2, 1)',
		easingInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
	},
	appExtensions: {},
};
