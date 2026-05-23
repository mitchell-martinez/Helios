import {
	AppCapability,
	DesktopShortcut,
	DesktopWallpaperMode,
	DesignTokens,
	DiscoverableApp,
	UserDesktopPreferences,
} from '@helios/contracts';
import { useEffect, useMemo, useState } from 'react';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../../shared/api/client';
import { DesignSystemGuide } from '../../design-system/DesignSystemGuide';
import { ThemeSwitcher } from '../../theme/ui/ThemeSwitcher';

type AppCenterCatalogItem = DiscoverableApp & {
	installed: boolean;
};

type AppCenterCatalogResponse = {
	role: string;
	grantedCapabilities: AppCapability[];
	apps: AppCenterCatalogItem[];
};

type ControlCenterPanelProps = {
	user: {
		username: string;
		displayName: string;
		role: string;
	};
	grantedCapabilities: AppCapability[];
	canWriteTheme: boolean;
	currentTheme: DesignTokens;
	onThemeChange: (tokens: DesignTokens) => Promise<void>;
	onAppsChanged: () => Promise<void>;
	onUserRefresh: () => Promise<void>;
	desktopPreferences: UserDesktopPreferences | null;
	onDesktopPreferencesChanged: () => void;
};

type UpdateProfileResponse = {
	success: boolean;
	user: {
		id: string;
		username: string;
		displayName: string;
		role: string;
	};
};

type ControlPage =
	| 'overview'
	| 'account'
	| 'security'
	| 'applications'
	| 'desktop'
	| 'design';

const CONTROL_PAGES: Array<{ id: ControlPage; label: string }> = [
	{ id: 'overview', label: 'Overview' },
	{ id: 'account', label: 'Account' },
	{ id: 'security', label: 'Security' },
	{ id: 'applications', label: 'Applications' },
	{ id: 'desktop', label: 'Desktop' },
	{ id: 'design', label: 'Design' },
];

const DEPRECATED_CONTROL_APP_IDS = new Set(['settings', 'design-system']);

const BUILTIN_WALLPAPERS = [
	{ id: 'onyx-dunes', label: 'Onyx Dunes' },
	{ id: 'carbon-grid', label: 'Carbon Grid' },
	{ id: 'aurora-slate', label: 'Aurora Slate' },
];

const WALLPAPER_MODES: Array<{ value: DesktopWallpaperMode; label: string }> = [
	{ value: 'fill', label: 'Fill' },
	{ value: 'fit', label: 'Fit' },
	{ value: 'center', label: 'Center' },
	{ value: 'tile', label: 'Tile' },
];

function nextShortcutPosition(shortcutCount: number): { x: number; y: number } {
	const column = shortcutCount % 3;
	const row = Math.floor(shortcutCount / 3);
	return {
		x: 24 + column * 96,
		y: 24 + row * 102,
	};
}

export function ControlCenterPanel({
	user,
	grantedCapabilities,
	canWriteTheme,
	currentTheme,
	onThemeChange,
	onAppsChanged,
	onUserRefresh,
	desktopPreferences,
	onDesktopPreferencesChanged,
}: ControlCenterPanelProps): JSX.Element {
	const [adminStatus, setAdminStatus] = useState<string>('');
	const [adminError, setAdminError] = useState<string | null>(null);
	const [catalog, setCatalog] = useState<AppCenterCatalogItem[]>([]);
	const [catalogLoading, setCatalogLoading] = useState(false);
	const [catalogError, setCatalogError] = useState<string | null>(null);
	const [actionError, setActionError] = useState<string | null>(null);
	const [activeAppAction, setActiveAppAction] = useState<string | null>(null);
	const [desktopActionError, setDesktopActionError] = useState<string | null>(null);
	const [desktopActionStatus, setDesktopActionStatus] = useState<string | null>(null);
	const [desktopBusy, setDesktopBusy] = useState(false);
	const [selectedAppShortcutId, setSelectedAppShortcutId] = useState('');
	const [fileShortcutLabel, setFileShortcutLabel] = useState('');
	const [fileShortcutPath, setFileShortcutPath] = useState('');
	const [wallpaperMode, setWallpaperMode] =
		useState<DesktopWallpaperMode>('fill');
	const [builtinWallpaperId, setBuiltinWallpaperId] = useState('onyx-dunes');
	const [wallpaperFilePath, setWallpaperFilePath] = useState('');
	const [profileUsername, setProfileUsername] = useState(user.username);
	const [profileDisplayName, setProfileDisplayName] = useState(user.displayName);
	const [profileBusy, setProfileBusy] = useState(false);
	const [profileStatus, setProfileStatus] = useState<string | null>(null);
	const [profileError, setProfileError] = useState<string | null>(null);
	const [currentPassword, setCurrentPassword] = useState('');
	const [newPassword, setNewPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [passwordBusy, setPasswordBusy] = useState(false);
	const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
	const [passwordError, setPasswordError] = useState<string | null>(null);
	const [activePage, setActivePage] = useState<ControlPage>('overview');
	const [startupAppIds, setStartupAppIds] = useState<string[]>(
		desktopPreferences?.startupAppIds ?? [],
	);

	const installedCount = useMemo(
		() => catalog.filter((app) => app.installed).length,
		[catalog],
	);

	const desktopShortcuts = desktopPreferences?.shortcuts ?? [];

	const installedApps = useMemo(
		() => catalog.filter((app) => app.installed),
		[catalog],
	);

	useEffect(() => {
		setProfileUsername(user.username);
		setProfileDisplayName(user.displayName);
	}, [user.displayName, user.username]);

	useEffect(() => {
		if (!desktopPreferences?.wallpaper) {
			setWallpaperMode('fill');
			setBuiltinWallpaperId('onyx-dunes');
			setWallpaperFilePath('');
			return;
		}

		setWallpaperMode(desktopPreferences.wallpaper.mode);
		if (desktopPreferences.wallpaper.source === 'builtin') {
			setBuiltinWallpaperId(desktopPreferences.wallpaper.value);
			setWallpaperFilePath('');
		} else {
			setWallpaperFilePath(desktopPreferences.wallpaper.value);
		}
	}, [desktopPreferences]);

	useEffect(() => {
		setStartupAppIds(desktopPreferences?.startupAppIds ?? []);
	}, [desktopPreferences?.startupAppIds]);

	async function loadCatalog(): Promise<void> {
		setCatalogLoading(true);
		setCatalogError(null);
		try {
			const response = await apiGet<AppCenterCatalogResponse>('/api/app-center/apps');
			setCatalog(
				(response.apps ?? []).filter(
					(app) => !DEPRECATED_CONTROL_APP_IDS.has(app.id),
				),
			);
		} catch (error) {
			setCatalogError(
				error instanceof Error
					? error.message
					: 'Could not load application catalog',
			);
		} finally {
			setCatalogLoading(false);
		}
	}

	async function handleUpdateProfile(): Promise<void> {
		if (!profileUsername.trim() || !profileDisplayName.trim()) {
			setProfileError('Username and display name are required.');
			return;
		}

		setProfileBusy(true);
		setProfileError(null);
		setProfileStatus(null);
		try {
			await apiPatch<UpdateProfileResponse, { username: string; displayName: string }>(
				'/api/auth/profile',
				{
					username: profileUsername.trim(),
					displayName: profileDisplayName.trim(),
				},
			);
			await onUserRefresh();
			setProfileStatus('Profile updated.');
		} catch (error) {
			setProfileError(
				error instanceof Error ? error.message : 'Could not update profile',
			);
		} finally {
			setProfileBusy(false);
		}
	}

	async function handleChangePassword(): Promise<void> {
		if (!currentPassword || !newPassword || !confirmPassword) {
			setPasswordError('All password fields are required.');
			return;
		}

		if (newPassword !== confirmPassword) {
			setPasswordError('New password confirmation does not match.');
			return;
		}

		setPasswordBusy(true);
		setPasswordError(null);
		setPasswordStatus(null);
		try {
			await apiPatch<{ success: boolean }, { currentPassword: string; newPassword: string }>(
				'/api/auth/password',
				{
					currentPassword,
					newPassword,
				},
			);
			setPasswordStatus('Password updated successfully.');
			setCurrentPassword('');
			setNewPassword('');
			setConfirmPassword('');
		} catch (error) {
			setPasswordError(
				error instanceof Error ? error.message : 'Could not update password',
			);
		} finally {
			setPasswordBusy(false);
		}
	}

	useEffect(() => {
		void loadCatalog();
	}, []);

	async function handleInstallToggle(app: AppCenterCatalogItem): Promise<void> {
		setActionError(null);
		setActiveAppAction(app.id);

		try {
			if (app.installed) {
				await apiDelete<{ success: boolean }>(
					`/api/app-center/apps/${encodeURIComponent(app.id)}/install`,
				);
			} else {
				await apiPost<{ success: boolean }, Record<string, never>>(
					`/api/app-center/apps/${encodeURIComponent(app.id)}/install`,
					{},
				);
			}

			await Promise.all([loadCatalog(), onAppsChanged()]);
		} catch (error) {
			setActionError(
				error instanceof Error
					? error.message
					: `Could not ${app.installed ? 'remove' : 'install'} ${app.name}`,
			);
		} finally {
			setActiveAppAction(null);
		}
	}

	async function handleAdminPing(): Promise<void> {
		setAdminError(null);
		setAdminStatus('Checking workspace status...');

		try {
			const response = await apiPost<{ status: string; message: string }, Record<string, never>>(
				'/api/system/admin/ping',
				{},
			);
			setAdminStatus(response.message);
		} catch (error) {
			setAdminStatus('');
			setAdminError(error instanceof Error ? error.message : 'Could not complete the check');
		}
	}

	async function persistShortcuts(shortcuts: DesktopShortcut[]): Promise<void> {
		setDesktopBusy(true);
		setDesktopActionError(null);
		setDesktopActionStatus(null);
		try {
			await apiPatch<UserDesktopPreferences, { shortcuts: DesktopShortcut[] }>(
				'/api/user/preferences/shortcuts',
				{ shortcuts },
			);
			setDesktopActionStatus('Desktop shortcuts updated.');
			onDesktopPreferencesChanged();
		} catch (error) {
			setDesktopActionError(
				error instanceof Error
					? error.message
					: 'Could not update desktop shortcuts',
			);
		} finally {
			setDesktopBusy(false);
		}
	}

	async function handleAddAppShortcut(): Promise<void> {
		if (!selectedAppShortcutId) {
			setDesktopActionError('Select an app to add as a shortcut.');
			return;
		}

		const app = installedApps.find((entry) => entry.id === selectedAppShortcutId);
		if (!app) {
			setDesktopActionError('Selected app is not available.');
			return;
		}

		const alreadyExists = desktopShortcuts.some(
			(shortcut) => shortcut.kind === 'app' && shortcut.appId === app.id,
		);
		if (alreadyExists) {
			setDesktopActionError('That app already has a desktop shortcut.');
			return;
		}

		const shortcut: DesktopShortcut = {
			id: `app-${app.id}`,
			kind: 'app',
			label: app.name,
			appId: app.id,
			position: nextShortcutPosition(desktopShortcuts.length),
		};

		await persistShortcuts([...desktopShortcuts, shortcut]);
	}

	async function handleAddFileShortcut(): Promise<void> {
		if (!fileShortcutPath.trim()) {
			setDesktopActionError('Enter a file path for the shortcut.');
			return;
		}

		const normalizedPath = fileShortcutPath.trim().startsWith('/')
			? fileShortcutPath.trim()
			: `/${fileShortcutPath.trim()}`;
		const label = fileShortcutLabel.trim() || normalizedPath.split('/').pop() || 'File';

		const shortcut: DesktopShortcut = {
			id: `file-${Date.now()}`,
			kind: 'file',
			label,
			path: normalizedPath,
			position: nextShortcutPosition(desktopShortcuts.length),
		};

		await persistShortcuts([...desktopShortcuts, shortcut]);
		setFileShortcutLabel('');
		setFileShortcutPath('');
	}

	async function handleRemoveShortcut(shortcutId: string): Promise<void> {
		await persistShortcuts(
			desktopShortcuts.filter((shortcut) => shortcut.id !== shortcutId),
		);
	}

	async function handleSetBuiltinWallpaper(): Promise<void> {
		setDesktopBusy(true);
		setDesktopActionError(null);
		setDesktopActionStatus(null);
		try {
			await apiPatch<UserDesktopPreferences, {
				wallpaper: {
					source: 'builtin';
					value: string;
					mode: DesktopWallpaperMode;
				};
			}>('/api/user/preferences/wallpaper', {
				wallpaper: {
					source: 'builtin',
					value: builtinWallpaperId,
					mode: wallpaperMode,
				},
			});
			setDesktopActionStatus('Wallpaper updated.');
			onDesktopPreferencesChanged();
		} catch (error) {
			setDesktopActionError(
				error instanceof Error ? error.message : 'Could not update wallpaper',
			);
		} finally {
			setDesktopBusy(false);
		}
	}

	async function handleSetFileWallpaper(): Promise<void> {
		if (!wallpaperFilePath.trim()) {
			setDesktopActionError('Enter an image path for wallpaper.');
			return;
		}

		const normalizedPath = wallpaperFilePath.trim().startsWith('/')
			? wallpaperFilePath.trim()
			: `/${wallpaperFilePath.trim()}`;

		setDesktopBusy(true);
		setDesktopActionError(null);
		setDesktopActionStatus(null);
		try {
			await apiPatch<UserDesktopPreferences, {
				wallpaper: {
					source: 'file';
					value: string;
					mode: DesktopWallpaperMode;
				};
			}>('/api/user/preferences/wallpaper', {
				wallpaper: {
					source: 'file',
					value: normalizedPath,
					mode: wallpaperMode,
				},
			});
			setDesktopActionStatus('Wallpaper updated.');
			onDesktopPreferencesChanged();
		} catch (error) {
			setDesktopActionError(
				error instanceof Error ? error.message : 'Could not update wallpaper',
			);
		} finally {
			setDesktopBusy(false);
		}
	}

	async function handleClearWallpaper(): Promise<void> {
		setDesktopBusy(true);
		setDesktopActionError(null);
		setDesktopActionStatus(null);
		try {
			await apiPatch<UserDesktopPreferences, { wallpaper: null }>(
				'/api/user/preferences/wallpaper',
				{ wallpaper: null },
			);
			setDesktopActionStatus('Wallpaper reset to default.');
			onDesktopPreferencesChanged();
		} catch (error) {
			setDesktopActionError(
				error instanceof Error ? error.message : 'Could not clear wallpaper',
			);
		} finally {
			setDesktopBusy(false);
		}
	}

	async function persistStartupApps(nextStartupAppIds: string[]): Promise<void> {
		setDesktopBusy(true);
		setDesktopActionError(null);
		setDesktopActionStatus(null);
		try {
			await apiPatch<UserDesktopPreferences, { appIds: string[] }>(
				'/api/user/preferences/startup-apps',
				{ appIds: nextStartupAppIds },
			);
			setStartupAppIds(nextStartupAppIds);
			setDesktopActionStatus('Startup apps updated.');
			onDesktopPreferencesChanged();
		} catch (error) {
			setDesktopActionError(
				error instanceof Error
					? error.message
					: 'Could not update startup apps',
			);
		} finally {
			setDesktopBusy(false);
		}
	}

	async function handleToggleStartupApp(appId: string): Promise<void> {
		const nextStartupAppIds = startupAppIds.includes(appId)
			? startupAppIds.filter((current) => current !== appId)
			: [...startupAppIds, appId];

		await persistStartupApps(nextStartupAppIds);
	}

	return (
		<div className='control-panel'>
			<nav className='control-nav' aria-label='Control Centre pages'>
				{CONTROL_PAGES.map((page) => (
					<button
						key={page.id}
						type='button'
						className={`control-nav-item${activePage === page.id ? ' is-active' : ''}`}
						onClick={() => setActivePage(page.id)}
					>
						{page.label}
					</button>
				))}
			</nav>

			<div className='control-page'>
				{activePage === 'overview' && (
					<div className='control-page-grid'>
						<section className='control-card'>
							<h3>Profile</h3>
							<p>
								{user.displayName} ({user.username})
							</p>
							<p>Access level: {user.role}</p>
							<p>Current style: {currentTheme.themeId}</p>
						</section>

						<section className='control-card'>
							<h3>Access</h3>
							<ul className='control-capabilities'>
								{grantedCapabilities.map((capability) => (
									<li key={capability}>{capability}</li>
								))}
							</ul>
						</section>

						<section className='control-card'>
							<h3>Appearance</h3>
							<p>Adjust the look and feel for your workspace.</p>
							<ThemeSwitcher onThemeChange={onThemeChange} canWriteTheme={canWriteTheme} />
						</section>

						<section className='control-card'>
							<h3>Quick Actions</h3>
							<button type='button' disabled={!grantedCapabilities.includes('admin.users')} onClick={() => void handleAdminPing()}>
								Check workspace
							</button>
							{adminStatus && <p>{adminStatus}</p>}
							{adminError && <p className='error'>{adminError}</p>}
						</section>
					</div>
				)}

				{activePage === 'account' && (
					<section className='control-card'>
						<h3>Account Settings</h3>
						<div className='control-form-grid'>
							<label>
								<span>Username</span>
								<input
									type='text'
									value={profileUsername}
									onChange={(event) => setProfileUsername(event.target.value)}
								/>
							</label>
							<label>
								<span>Display Name</span>
								<input
									type='text'
									value={profileDisplayName}
									onChange={(event) => setProfileDisplayName(event.target.value)}
								/>
							</label>
							<button
								type='button'
								onClick={() => {
									void handleUpdateProfile();
								}}
								disabled={profileBusy}
							>
								{profileBusy ? 'Saving...' : 'Save Profile'}
							</button>
						</div>
						{profileStatus && <p>{profileStatus}</p>}
						{profileError && <p className='error'>{profileError}</p>}
					</section>
				)}

				{activePage === 'security' && (
					<section className='control-card'>
						<h3>Security</h3>
						<div className='control-form-grid'>
							<label>
								<span>Current Password</span>
								<input
									type='password'
									value={currentPassword}
									onChange={(event) => setCurrentPassword(event.target.value)}
								/>
							</label>
							<label>
								<span>New Password</span>
								<input
									type='password'
									value={newPassword}
									onChange={(event) => setNewPassword(event.target.value)}
								/>
							</label>
							<label>
								<span>Confirm New Password</span>
								<input
									type='password'
									value={confirmPassword}
									onChange={(event) => setConfirmPassword(event.target.value)}
								/>
							</label>
							<button
								type='button'
								onClick={() => {
									void handleChangePassword();
								}}
								disabled={passwordBusy}
							>
								{passwordBusy ? 'Updating...' : 'Update Password'}
							</button>
						</div>
						{passwordStatus && <p>{passwordStatus}</p>}
						{passwordError && <p className='error'>{passwordError}</p>}
					</section>
				)}

				{activePage === 'applications' && (
					<section className='control-card'>
						<h3>Application Center</h3>
						<p>
							Installed: {installedCount} / {catalog.length}
						</p>
						<p>Drag installed apps from this list onto the desktop to pin them.</p>
						{catalogLoading && <p>Loading app catalog...</p>}
						{catalogError && <p className='error'>{catalogError}</p>}
						{actionError && <p className='error'>{actionError}</p>}
						<div className='app-center-list'>
							{catalog.map((app) => (
								<div
									key={app.id}
									className={`app-center-item${app.installed ? ' is-draggable' : ''}`}
									draggable={app.installed}
									onDragStart={(event) => {
										event.dataTransfer.setData('text/helios-app-id', app.id);
										event.dataTransfer.effectAllowed = 'copy';
									}}
								>
									<div>
										<strong>{app.name}</strong>
										<p>
											{app.category} · {app.installed ? 'Installed' : 'Not installed'}
										</p>
										{!app.canLaunch && (
											<p className='error'>
												Missing capabilities: {app.missingCapabilities.join(', ')}
											</p>
										)}
									</div>
									<button
										type='button'
										onClick={() => void handleInstallToggle(app)}
										disabled={activeAppAction === app.id}
									>
										{activeAppAction === app.id
											? 'Saving...'
											: app.installed
												? 'Remove'
												: 'Install'}
									</button>
								</div>
							))}
						</div>
					</section>
				)}

				{activePage === 'desktop' && (
					<section className='control-card'>
						<h3>Desktop Personalization</h3>
						<p>Add or remove desktop icons and choose your wallpaper.</p>

						<div className='desktop-customization-grid'>
							<div className='desktop-customization-group'>
								<h4>App Shortcuts</h4>
								<div className='desktop-customization-row'>
									<select
										value={selectedAppShortcutId}
										onChange={(event) => setSelectedAppShortcutId(event.target.value)}
									>
										<option value=''>Select an installed app</option>
										{installedApps.map((app) => (
											<option key={app.id} value={app.id}>
												{app.name}
											</option>
										))}
									</select>
									<button
										type='button'
										onClick={() => {
											void handleAddAppShortcut();
										}}
										disabled={desktopBusy}
									>
										Add App Icon
									</button>
								</div>
							</div>

							<div className='desktop-customization-group'>
								<h4>File Shortcuts</h4>
								<div className='desktop-customization-row'>
									<input
										type='text'
										placeholder='Label (optional)'
										value={fileShortcutLabel}
										onChange={(event) => setFileShortcutLabel(event.target.value)}
									/>
									<input
										type='text'
										placeholder='/docs/readme.txt'
										value={fileShortcutPath}
										onChange={(event) => setFileShortcutPath(event.target.value)}
									/>
									<button
										type='button'
										onClick={() => {
											void handleAddFileShortcut();
										}}
										disabled={desktopBusy}
									>
										Add File Icon
									</button>
								</div>
							</div>

							<div className='desktop-customization-group'>
								<h4>Wallpaper</h4>
								<div className='desktop-customization-row'>
									<select
										value={wallpaperMode}
										onChange={(event) =>
											setWallpaperMode(event.target.value as DesktopWallpaperMode)
										}
									>
										{WALLPAPER_MODES.map((mode) => (
											<option key={mode.value} value={mode.value}>
												{mode.label}
											</option>
										))}
									</select>
									<select
										value={builtinWallpaperId}
										onChange={(event) => setBuiltinWallpaperId(event.target.value)}
									>
										{BUILTIN_WALLPAPERS.map((wallpaper) => (
											<option key={wallpaper.id} value={wallpaper.id}>
												{wallpaper.label}
											</option>
										))}
									</select>
									<button
										type='button'
										onClick={() => {
											void handleSetBuiltinWallpaper();
										}}
										disabled={desktopBusy}
									>
										Use Built-in
									</button>
								</div>

								<div className='desktop-customization-row'>
									<input
										type='text'
										placeholder='/wallpapers/photo.jpg'
										value={wallpaperFilePath}
										onChange={(event) => setWallpaperFilePath(event.target.value)}
									/>
									<button
										type='button'
										onClick={() => {
											void handleSetFileWallpaper();
										}}
										disabled={desktopBusy}
									>
										Use File
									</button>
									<button
										type='button'
										onClick={() => {
											void handleClearWallpaper();
										}}
										disabled={desktopBusy}
									>
										Reset
									</button>
								</div>
							</div>

							<div className='desktop-customization-group'>
								<h4>Startup Apps</h4>
								{installedApps.length === 0 ? (
									<p>No installed apps available for startup.</p>
								) : (
									<div className='desktop-startup-list'>
										{installedApps.map((app) => (
											<label key={`startup-${app.id}`} className='desktop-startup-item'>
												<input
													type='checkbox'
													checked={startupAppIds.includes(app.id)}
													onChange={() => {
														void handleToggleStartupApp(app.id);
													}}
													disabled={desktopBusy}
												/>
												<span>{app.name}</span>
											</label>
										))}
									</div>
								)}
							</div>

							<div className='desktop-customization-group'>
								<h4>Current Desktop Icons</h4>
								{desktopShortcuts.length === 0 ? (
									<p>No custom shortcuts yet. Add one above.</p>
								) : (
									<div className='desktop-shortcut-list'>
										{desktopShortcuts.map((shortcut) => (
											<div key={shortcut.id} className='desktop-shortcut-item'>
												<span>
													{shortcut.label} ({shortcut.kind})
												</span>
												<button
													type='button'
													onClick={() => {
														void handleRemoveShortcut(shortcut.id);
													}}
													disabled={desktopBusy}
												>
													Remove
												</button>
											</div>
										))}
									</div>
								)}
							</div>
						</div>

						{desktopActionStatus && <p>{desktopActionStatus}</p>}
						{desktopActionError && <p className='error'>{desktopActionError}</p>}
					</section>
				)}

				{activePage === 'design' && (
					<section className='control-card'>
						<h3>Design System</h3>
						<p>Unified design tokens, components, and accessibility guidance.</p>
						<div className='control-design-system-shell'>
							<DesignSystemGuide />
						</div>
					</section>
				)}
			</div>
		</div>
	);
}
