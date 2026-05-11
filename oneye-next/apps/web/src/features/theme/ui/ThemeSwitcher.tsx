import { DesignTokens, designTokenSchema } from '@oneye/contracts';
import { defaultTokens } from '@oneye/ui-kit';

const darkTokens: DesignTokens = {
	...defaultTokens,
	themeId: 'onyx-dark',
	colors: {
		...defaultTokens.colors,
		surface: {
			base: '#101318',
			muted: '#181d25',
			subtle: '#242b35',
			contrast: '#f5f7fa',
		},
		text: {
			base: '#f5f7fa',
			muted: '#c8d0db',
			subtle: '#9ca7b8',
			contrast: '#0d1218',
		},
		accent: {
			base: '#000000',
			muted: '#0d0d0d',
			subtle: '#1f1f1f',
			contrast: '#ffffff',
		},
		focus: {
			base: '#ffffff',
			ring: 'rgba(255, 255, 255, 0.28)',
		},
	},
};

type ThemeSwitcherProps = {
	onThemeChange: (tokens: DesignTokens) => void;
	canWriteTheme: boolean;
};

export function ThemeSwitcher({
	onThemeChange,
	canWriteTheme,
}: ThemeSwitcherProps): JSX.Element {
	return (
		<div className='theme-switcher'>
			<button
				type='button'
				disabled={!canWriteTheme}
				onClick={() => onThemeChange(designTokenSchema.parse(defaultTokens))}
			>
				Light
			</button>
			<button
				type='button'
				disabled={!canWriteTheme}
				onClick={() => onThemeChange(designTokenSchema.parse(darkTokens))}
			>
				Dark
			</button>
		</div>
	);
}
