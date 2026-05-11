import { PropsWithChildren, createContext, useContext, useMemo } from 'react';
import { DesignTokens, designTokenSchema } from '@oneye/contracts';
import { defaultTokens } from './default-tokens';

type ThemeContextValue = {
	tokens: DesignTokens;
};

const ThemeContext = createContext<ThemeContextValue>({
	tokens: defaultTokens,
});

function applyTokensToDocument(tokens: DesignTokens): void {
	if (typeof document === 'undefined') {
		return;
	}

	const root = document.documentElement;
	const isDark = tokens.themeId.toLowerCase().includes('dark');
	root.setAttribute('data-theme', isDark ? 'dark' : 'light');

	root.style.setProperty('--color-surface', tokens.colors.surface.base);
	root.style.setProperty('--color-surface-muted', tokens.colors.surface.muted);
	root.style.setProperty('--color-surface-subtle', tokens.colors.surface.subtle);
	root.style.setProperty('--color-text', tokens.colors.text.base);
	root.style.setProperty('--color-text-muted', tokens.colors.text.muted);
	root.style.setProperty('--color-text-subtle', tokens.colors.text.subtle);
	root.style.setProperty('--color-accent', tokens.colors.accent.base);
	root.style.setProperty('--color-accent-hover', tokens.colors.accent.muted);
	root.style.setProperty('--color-accent-active', tokens.colors.accent.subtle);
	root.style.setProperty('--color-focus', tokens.colors.focus?.ring ?? 'rgba(0, 0, 0, 0.22)');
	root.style.setProperty('--border-color-focus', tokens.colors.focus?.base ?? '#111111');
	root.style.setProperty(
		'--color-accent-contrast',
		tokens.colors.accent.contrast ?? '#ffffff',
	);
	root.style.setProperty('--font-sans', tokens.typography.fontFamilySans);
	root.style.setProperty('--font-mono', tokens.typography.fontFamilyMono);
	root.style.setProperty(
		'--radius-md',
		tokens.spacing.radiusMd ?? '8px',
	);
	root.style.setProperty('--motion-normal', tokens.motion.durationNormal);
}

export function ThemeProvider({
	tokens = defaultTokens,
	children,
}: PropsWithChildren<{ tokens?: DesignTokens }>): JSX.Element {
	const validated = useMemo(() => designTokenSchema.parse(tokens), [tokens]);
	applyTokensToDocument(validated);

	return (
		<ThemeContext.Provider value={{ tokens: validated }}>
			{children}
		</ThemeContext.Provider>
	);
}

export function useThemeTokens(): DesignTokens {
	return useContext(ThemeContext).tokens;
}
