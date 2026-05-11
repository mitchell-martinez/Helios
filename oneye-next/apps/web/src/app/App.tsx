import { useEffect, useMemo, useState } from 'react';
import { AppCapability, DesignTokens, DiscoverableApp } from '@oneye/contracts';
import { ThemeProvider, defaultTokens } from '@oneye/ui-kit';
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

const APP_CATEGORIES: DiscoverableApp['category'][] = [
	'system',
	'productivity',
	'communication',
	'admin',
	'media',
	'utility',
];

const CATEGORY_LABELS: Record<DiscoverableApp['category'], string> = {
	system: 'System',
	productivity: 'Productivity',
	communication: 'Communication',
	admin: 'Admin',
	media: 'Media',
	utility: 'Utility',
};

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
	const [openCategory, setOpenCategory] = useState<
		DiscoverableApp['category'] | null
	>(null);

	const canWriteTheme = useMemo(
		() => grantedCapabilities.includes('theme.write'),
		[grantedCapabilities],
	);

	const canReadTheme = useMemo(
		() => grantedCapabilities.includes('theme.read'),
		[grantedCapabilities],
	);

	const appsByCategory = useMemo(() => {
		return APP_CATEGORIES.map((category) => ({
			category,
			label: CATEGORY_LABELS[category],
			apps: apps.filter((app) => app.category === category),
		})).filter((group) => group.apps.length > 0);
	}, [apps]);

	useEffect(() => {
		if (appsByCategory.length === 0) {
			setOpenCategory(null);
			return;
		}

		setOpenCategory((current) => {
			if (
				current &&
				appsByCategory.some((group) => group.category === current)
			) {
				return current;
			}

			return appsByCategory[0]?.category ?? null;
		});
	}, [appsByCategory]);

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

	useEffect(() => {
		if (!user) {
			setApps([]);
			setAppsError(null);
			setAppsLoading(false);
			return;
		}

		setAppsLoading(true);
		setAppsError(null);
		apiGet<AppListResponse>('/api/apps')
			.then((response) => {
				setApps(response.apps ?? []);
			})
			.catch((error: unknown) => {
				setAppsError(
					error instanceof Error
						? error.message
						: 'Failed to load applications',
				);
			})
			.finally(() => {
				setAppsLoading(false);
			});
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
		setLaunchRequest({
			appId,
			token: Date.now(),
		});
	}

	function toggleCategory(category: DiscoverableApp['category']): void {
		setOpenCategory((current) => (current === category ? null : category));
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
					<div className='toolbar-center'>
						<details className='applications-menu'>
							<summary>Applications</summary>
							<div className='applications-menu-panel'>
								{appsLoading && (
									<p className='applications-menu-empty'>
										Loading applications...
									</p>
								)}
								{appsError && (
									<p className='applications-menu-empty error'>{appsError}</p>
								)}
								{!appsLoading && !appsError && appsByCategory.length === 0 && (
									<p className='applications-menu-empty'>
										No applications available.
									</p>
								)}
								{appsByCategory.length > 0 && (
									<ul className='applications-category-list'>
										{appsByCategory.map((group) => {
											const isOpen = openCategory === group.category;

											return (
												<li
													key={group.category}
													className={`applications-category${isOpen ? ' is-open' : ''}`}
												>
													<button
														type='button'
														className='applications-category-trigger'
														onClick={() => toggleCategory(group.category)}
														aria-expanded={isOpen}
													>
														<span>{group.label}</span>
														<span className='applications-submenu-caret'>
															▸
														</span>
													</button>
													{isOpen && (
														<ul className='applications-submenu-list'>
															{group.apps.map((app) => (
																<li key={app.id}>
																	<button
																		type='button'
																		className='applications-menu-item'
																		disabled={!app.canLaunch}
																		onClick={() => requestAppLaunch(app.id)}
																		title={
																			app.canLaunch
																				? `Open ${app.name}`
																				: `Missing capabilities: ${app.missingCapabilities.join(', ')}`
																		}
																	>
																		<span>{app.name}</span>
																		{!app.canLaunch && (
																			<small>Restricted</small>
																		)}
																	</button>
																</li>
															))}
														</ul>
													)}
												</li>
											);
										})}
									</ul>
								)}
							</div>
						</details>
					</div>
					<div className='toolbar-actions'>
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
					apps={apps}
					appsLoading={appsLoading}
					appsError={appsError}
					launchRequest={launchRequest}
				/>
			</main>
		</ThemeProvider>
	);
}
