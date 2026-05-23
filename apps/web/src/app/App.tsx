import { AppCapability, DesignTokens, DiscoverableApp } from '@helios/contracts';
import { ThemeProvider, defaultTokens } from '@helios/ui-kit';
import { useEffect, useMemo, useState } from 'react';
import { LoginView } from '../features/auth/ui/LoginView';
import { DesktopShell } from '../features/shell/ui/DesktopShell';
import { ThemeSwitcher } from '../features/theme/ui/ThemeSwitcher';
import { ApiError, apiGet, apiPost, apiPut } from '../shared/api/client';

type AuthenticatedUser = {
	id: string;
	username: string;
	displayName: string;
	role: string;
};

type AuthResponse = {
	authenticated: boolean;
	user?: AuthenticatedUser;
	grantedCapabilities: AppCapability[];
};

type ThemeResponse = {
	tokens: DesignTokens;
	updatedAt: string;
	updatedBy: string | null;
};

type AppListResponse = {
	role: string;
	grantedCapabilities: AppCapability[];
	apps: DiscoverableApp[];
};

type LaunchRequest = {
	appId: string;
	token: number;
};

const CONTROL_PANEL_ALIASES = new Set(['control', 'settings', 'design-system']);

export function App(): JSX.Element {
	const [tokens, setTokens] = useState<DesignTokens>(defaultTokens);
	const [authLoading, setAuthLoading] = useState(true);
	const [authError, setAuthError] = useState<string | null>(null);
	const [user, setUser] = useState<AuthenticatedUser | null>(null);
	const [grantedCapabilities, setGrantedCapabilities] = useState<
		AppCapability[]
	>([]);
	const [apps, setApps] = useState<DiscoverableApp[]>([]);
	const [appsLoading, setAppsLoading] = useState(false);
	const [appsError, setAppsError] = useState<string | null>(null);
	const [launchRequest, setLaunchRequest] = useState<LaunchRequest | null>(
		null,
	);

	const canWriteTheme = useMemo(
		() => grantedCapabilities.includes('theme.write'),
		[grantedCapabilities],
	);

	const canReadTheme = useMemo(
		() => grantedCapabilities.includes('theme.read'),
		[grantedCapabilities],
	);

	const visibleApps = useMemo(
		() => apps.filter((app) => !CONTROL_PANEL_ALIASES.has(app.id) || app.id === 'control'),
		[apps],
	);

	const appCenterApp = useMemo(
		() => apps.find((app) => app.id === 'control') ?? null,
		[apps],
	);

	async function loadTheme(): Promise<void> {
		if (!canReadTheme) {
			setTokens(defaultTokens);
			return;
		}

		try {
			const theme = await apiGet<ThemeResponse>('/api/theme/active');
			setTokens(theme.tokens);
		} catch {
			setTokens(defaultTokens);
		}
	}

	async function bootstrapSession(): Promise<void> {
		setAuthLoading(true);
		setAuthError(null);
		try {
			const response = await apiGet<AuthResponse>('/api/auth/me');
			if (!response.authenticated || !response.user) {
				setUser(null);
				setGrantedCapabilities([]);
				setTokens(defaultTokens);
				setAuthLoading(false);
				return;
			}

			setUser(response.user);
			setGrantedCapabilities(response.grantedCapabilities);
			if (response.grantedCapabilities.includes('theme.read')) {
				const theme = await apiGet<ThemeResponse>('/api/theme/active');
				setTokens(theme.tokens);
			}
		} catch (error) {
			setAuthError(
				error instanceof Error ? error.message : 'Failed to bootstrap session',
			);
			setUser(null);
			setGrantedCapabilities([]);
			setTokens(defaultTokens);
		} finally {
			setAuthLoading(false);
		}
	}

	useEffect(() => {
		void bootstrapSession();
	}, []);

	async function loadApps(): Promise<void> {
		if (!user) {
			setApps([]);
			setAppsError(null);
			setAppsLoading(false);
			return;
		}

		setAppsLoading(true);
		setAppsError(null);
		try {
			const response = await apiGet<AppListResponse>('/api/apps');
			setApps(response.apps ?? []);
		} catch (error) {
			setAppsError(
				error instanceof Error ? error.message : 'Failed to load applications',
			);
		} finally {
			setAppsLoading(false);
		}
	}

	useEffect(() => {
		void loadApps();
	}, [user]);

	async function handleLogin(credentials: {
		username: string;
		password: string;
	}): Promise<void> {
		setAuthLoading(true);
		setAuthError(null);
		try {
			const response = await apiPost<AuthResponse, typeof credentials>(
				'/api/auth/login',
				credentials,
			);

			if (!response.authenticated || !response.user) {
				setAuthError('Authentication failed');
				return;
			}

			setUser(response.user);
			setGrantedCapabilities(response.grantedCapabilities);
			if (response.grantedCapabilities.includes('theme.read')) {
				const theme = await apiGet<ThemeResponse>('/api/theme/active');
				setTokens(theme.tokens);
			} else {
				setTokens(defaultTokens);
			}
		} catch (error) {
			if (error instanceof ApiError && error.status === 401) {
				setAuthError('Invalid username or password');
			} else {
				setAuthError(error instanceof Error ? error.message : 'Sign-in failed');
			}
		} finally {
			setAuthLoading(false);
		}
	}

	async function handleLogout(): Promise<void> {
		setAuthLoading(true);
		setAuthError(null);
		try {
			await apiPost<{ success: boolean }, Record<string, never>>(
				'/api/auth/logout',
				{},
			);
		} catch {
			// Ignore logout errors and clear local session state anyway.
		}

		setUser(null);
		setGrantedCapabilities([]);
		setApps([]);
		setAppsError(null);
		setLaunchRequest(null);
		setTokens(defaultTokens);
		setAuthLoading(false);
	}

	function requestAppLaunch(appId: string): void {
		const resolvedAppId = CONTROL_PANEL_ALIASES.has(appId) ? 'control' : appId;
		setLaunchRequest({
			appId: resolvedAppId,
			token: Date.now(),
		});
	}

	async function refreshCurrentUser(): Promise<void> {
		try {
			const response = await apiGet<AuthResponse>('/api/auth/me');
			if (!response.authenticated || !response.user) {
				setUser(null);
				setGrantedCapabilities([]);
				setApps([]);
				return;
			}

			setUser(response.user);
			setGrantedCapabilities(response.grantedCapabilities);
		} catch (error) {
			setAuthError(
				error instanceof Error ? error.message : 'Failed to refresh user session',
			);
		}
	}


	async function handleThemeChange(nextTokens: DesignTokens): Promise<void> {
		setTokens(nextTokens);
		if (!canWriteTheme) {
			return;
		}

		try {
			const updated = await apiPut<ThemeResponse, { tokens: DesignTokens }>(
				'/api/theme/active',
				{ tokens: nextTokens },
			);
			setTokens(updated.tokens);
		} catch (error) {
			setAuthError(
				error instanceof Error
					? `Failed to persist theme: ${error.message}`
					: 'Failed to persist theme',
			);
			await loadTheme();
		}
	}

	if (!user) {
		return (
			<ThemeProvider tokens={tokens}>
				<LoginView
					onSubmit={handleLogin}
					error={authError}
					loading={authLoading}
				/>
			</ThemeProvider>
		);
	}

	return (
		<ThemeProvider tokens={tokens}>
			<main className='os-layout'>
				<header className='os-toolbar'>
					<div className='toolbar-left'>
						<h1>Welcome to Helios</h1>
						<p>
							{user.displayName} ({user.role})
						</p>
					</div>
					<div className='toolbar-actions'>
						<button
							type='button'
							onClick={() => requestAppLaunch('control')}
							disabled={!appCenterApp?.canLaunch}
							title={
								appCenterApp?.canLaunch
									? 'Open Application Centre'
									: appCenterApp
										? `Missing capabilities: ${appCenterApp.missingCapabilities.join(', ')}`
										: 'Application Centre is unavailable'
							}
						>
							Application Centre
						</button>
						<ThemeSwitcher
							onThemeChange={handleThemeChange}
							canWriteTheme={canWriteTheme}
						/>
						<button type='button' onClick={() => void handleLogout()}>
							Sign out
						</button>
					</div>
				</header>
				{authError && <p className='error auth-banner'>{authError}</p>}
				<DesktopShell
					user={user}
					grantedCapabilities={grantedCapabilities}
					canWriteTheme={canWriteTheme}
					currentTheme={tokens}
					onThemeChange={handleThemeChange}
					onAppsChanged={loadApps}
					onUserRefresh={refreshCurrentUser}
					apps={visibleApps}
					appsLoading={appsLoading}
					appsError={appsError}
					launchRequest={launchRequest}
				/>
			</main>
		</ThemeProvider>
	);
}
