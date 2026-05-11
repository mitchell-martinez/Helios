import { AppCapability, DesignTokens } from '@oneye/contracts';
import { useState } from 'react';
import { apiPost } from '../../../shared/api/client';
import { ThemeSwitcher } from '../../theme/ui/ThemeSwitcher';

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
};

export function ControlCenterPanel({
	user,
	grantedCapabilities,
	canWriteTheme,
	currentTheme,
	onThemeChange,
}: ControlCenterPanelProps): JSX.Element {
	const [adminStatus, setAdminStatus] = useState<string>('');
	const [adminError, setAdminError] = useState<string | null>(null);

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
		</div>
	);
}