import { AppCapability, DesignTokens, DiscoverableApp } from '@helios/contracts';
import { useEffect, useMemo, useState } from 'react';
import { apiDelete, apiGet, apiPost } from '../../../shared/api/client';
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
};

export function ControlCenterPanel({
	user,
	grantedCapabilities,
	canWriteTheme,
	currentTheme,
	onThemeChange,
	onAppsChanged,
}: ControlCenterPanelProps): JSX.Element {
	const [adminStatus, setAdminStatus] = useState<string>('');
	const [adminError, setAdminError] = useState<string | null>(null);
	const [catalog, setCatalog] = useState<AppCenterCatalogItem[]>([]);
	const [catalogLoading, setCatalogLoading] = useState(false);
	const [catalogError, setCatalogError] = useState<string | null>(null);
	const [actionError, setActionError] = useState<string | null>(null);
	const [activeAppAction, setActiveAppAction] = useState<string | null>(null);

	const installedCount = useMemo(
		() => catalog.filter((app) => app.installed).length,
		[catalog],
	);

	async function loadCatalog(): Promise<void> {
		setCatalogLoading(true);
		setCatalogError(null);
		try {
			const response = await apiGet<AppCenterCatalogResponse>('/api/app-center/apps');
			setCatalog(response.apps ?? []);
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

	return (
		<div className='control-panel'>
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

			<section className='control-card app-center-card'>
				<h3>Application Center</h3>
				<p>
					Installed: {installedCount} / {catalog.length}
				</p>
				{catalogLoading && <p>Loading app catalog...</p>}
				{catalogError && <p className='error'>{catalogError}</p>}
				{actionError && <p className='error'>{actionError}</p>}
				<div className='app-center-list'>
					{catalog.map((app) => (
						<div key={app.id} className='app-center-item'>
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
		</div>
	);
}
