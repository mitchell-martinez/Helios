import { AppCapability, DesignTokens, DiscoverableApp } from '@helios/contracts';
import { useEffect, useState } from 'react';
import { apiPost } from '../../../shared/api/client';
import { CalculatorPanel } from '../../apps/ui/CalculatorPanel';
import { CalendarPanel } from '../../apps/ui/CalendarPanel';
import { DesignSystemPanel } from '../../apps/ui/DesignSystemPanel';
import { EditorPanel } from '../../apps/ui/EditorPanel';
import { ImageEditorPanel } from '../../apps/ui/ImageEditorPanel';
import { NotesPanel } from '../../apps/ui/NotesPanel';
import { SettingsPanel } from '../../apps/ui/SettingsPanel';
import { TerminalPanel } from '../../apps/ui/TerminalPanel';
import { ControlCenterPanel } from '../../control/ui/ControlCenterPanel';
import { FilesAppPanel } from '../../files/ui/FilesAppPanel';
import { useShellStore } from '../model/useShellStore';
import { DesktopIcon } from './DesktopIcon';
import { WindowFrame } from './WindowFrame';

type LaunchRequest = {
	appId: string;
	token: number;
};

type EditorOpenRequest = {
	path: string;
	token: number;
};

type ImageEditorOpenRequest = {
	path: string;
	token: number;
};

type DesktopShellProps = {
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
	apps: DiscoverableApp[];
	appsLoading: boolean;
	appsError: string | null;
	launchRequest: LaunchRequest | null;
};

export function DesktopShell({
	user,
	grantedCapabilities,
	canWriteTheme,
	currentTheme,
	onThemeChange,
	onAppsChanged,
	apps = [],
	appsLoading,
	appsError,
	launchRequest,
}: DesktopShellProps): JSX.Element {
	const [error, setError] = useState<string | null>(null);
	const [editorOpenRequest, setEditorOpenRequest] =
		useState<EditorOpenRequest | null>(null);
	const [imageEditorOpenRequest, setImageEditorOpenRequest] =
		useState<ImageEditorOpenRequest | null>(null);
	const {
		windows,
		launchWindow,
		closeWindow,
		focusWindow,
		moveWindow,
		resizeWindow,
		minimizeWindow,
		toggleMaximizeWindow,
		restoreWindow,
	} = useShellStore();

	async function handleLaunch(app: DiscoverableApp): Promise<boolean> {
		try {
			await apiPost<{ authorized: boolean; appId: string }, Record<string, never>>(
				`/api/apps/${encodeURIComponent(app.id)}/authorize-launch`,
				{},
			);
			launchWindow(app.id, app.name);
			return true;
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: `Unable to launch ${app.name}`,
			);
			return false;
		}
	}

	async function handleOpenFileInEditor(path: string): Promise<void> {
		const editorApp = apps.find((app) => app.id === 'editor');
		if (!editorApp) {
			setError('Editor app is not available in your catalog.');
			return;
		}

		if (!editorApp.canLaunch) {
			setError(
				`Cannot launch ${editorApp.name}. Missing capabilities: ${editorApp.missingCapabilities.join(', ')}`,
			);
			return;
		}

		const existingEditorWindow = windows.find(
			(windowItem) => windowItem.appId === 'editor',
		);

		if (existingEditorWindow) {
			restoreWindow(existingEditorWindow.id);
			focusWindow(existingEditorWindow.id);
		} else {
			const launched = await handleLaunch(editorApp);
			if (!launched) {
				return;
			}
		}

		setEditorOpenRequest({
			path,
			token: Date.now(),
		});
	}

	async function handleOpenFileInImageEditor(path: string): Promise<void> {
		const imageEditorApp = apps.find((app) => app.id === 'image-editor');
		if (!imageEditorApp) {
			setError('Image Editor app is not available in your catalog.');
			return;
		}

		if (!imageEditorApp.canLaunch) {
			setError(
				`Cannot launch ${imageEditorApp.name}. Missing capabilities: ${imageEditorApp.missingCapabilities.join(', ')}`,
			);
			return;
		}

		const existingImageEditorWindow = windows.find(
			(windowItem) => windowItem.appId === 'image-editor',
		);

		if (existingImageEditorWindow) {
			restoreWindow(existingImageEditorWindow.id);
			focusWindow(existingImageEditorWindow.id);
		} else {
			const launched = await handleLaunch(imageEditorApp);
			if (!launched) {
				return;
			}
		}

		setImageEditorOpenRequest({
			path,
			token: Date.now(),
		});
	}

	useEffect(() => {
		if (!launchRequest) {
			return;
		}

		const availableApps = apps ?? [];
		const targetApp = availableApps.find((app) => app.id === launchRequest.appId);
		if (!targetApp) {
			setError('Requested application is no longer available.');
			return;
		}

		if (!targetApp.canLaunch) {
			setError(
				`Cannot launch ${targetApp.name}. Missing capabilities: ${targetApp.missingCapabilities.join(', ')}`,
			);
			return;
		}

		void handleLaunch(targetApp);
	}, [launchRequest, apps]);

	return (
		<div className='desktop-shell'>
			<section className='desktop-canvas'>
				{appsLoading && <p className='canvas-status'>Loading applications...</p>}
				{appsError && <p className='canvas-status error'>{appsError}</p>}
				{error && <p className='canvas-status error'>{error}</p>}
				<div className='desktop-icon-grid' aria-label='Desktop'>
					{(apps ?? []).map((app) => (
						<DesktopIcon
							key={app.id}
							app={app}
							onLaunch={(launchApp) => {
								void handleLaunch(launchApp);
							}}
						/>
					))}
				</div>
				{windows
					.filter((windowItem) => !windowItem.minimized)
					.map((windowItem) => (
						<WindowFrame
							key={windowItem.id}
							windowItem={windowItem}
							onFocus={focusWindow}
							onClose={closeWindow}
							onMinimize={minimizeWindow}
							onToggleMaximize={toggleMaximizeWindow}
							onMove={moveWindow}
							onResize={resizeWindow}
						>
							{windowItem.appId === 'files' ? (
								<FilesAppPanel
									onOpenInEditor={(path) => {
										void handleOpenFileInEditor(path);
									}}
									onOpenInImageEditor={(path) => {
										void handleOpenFileInImageEditor(path);
									}}
								/>
							) : windowItem.appId === 'control' ? (
								<ControlCenterPanel
									user={user}
									grantedCapabilities={grantedCapabilities}
									canWriteTheme={canWriteTheme}
									currentTheme={currentTheme}
									onThemeChange={onThemeChange}
									onAppsChanged={onAppsChanged}
								/>
							) : windowItem.appId === 'editor' ? (
								<EditorPanel openRequest={editorOpenRequest} />
							) : windowItem.appId === 'calculator' ? (
								<CalculatorPanel />
							) : windowItem.appId === 'terminal' ? (
								<TerminalPanel />
							) : windowItem.appId === 'settings' ? (
								<SettingsPanel currentTheme={currentTheme} />
							) : windowItem.appId === 'calendar' ? (
								<CalendarPanel />
							) : windowItem.appId === 'notes' ? (
								<NotesPanel />
							) : windowItem.appId === 'design-system' ? (
								<DesignSystemPanel />
							) : windowItem.appId === 'image-editor' ? (
								<ImageEditorPanel openRequest={imageEditorOpenRequest} />
							) : (
								<>
									<p>App id: {windowItem.appId}</p>
									<p>This app is being prepared. Check back in a moment.</p>
								</>
							)}
						</WindowFrame>
					))}
			</section>
			<footer className='taskbar'>
				{windows.length === 0 && <span>No apps open yet</span>}
				<div className='taskbar-windows'>
					{windows.map((windowItem) => (
						<button
							key={windowItem.id}
							type='button'
							className={windowItem.minimized ? 'taskbar-item is-minimized' : 'taskbar-item'}
							onClick={() => {
								restoreWindow(windowItem.id);
								focusWindow(windowItem.id);
							}}
						>
							{windowItem.title}
						</button>
					))}
				</div>
			</footer>
		</div>
	);
}
