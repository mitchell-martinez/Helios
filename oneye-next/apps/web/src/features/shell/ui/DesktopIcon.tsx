import { type KeyboardEvent, useRef } from 'react';
import { DiscoverableApp } from '@oneye/contracts';

type DesktopIconProps = {
	app: DiscoverableApp;
	onLaunch: (app: DiscoverableApp) => void;
};

const APP_GLYPHS: Record<string, string> = {
	files: '📁',
	control: '⚙',
	calendar: '📅',
	notes: '📝',
	terminal: '⬛',
	settings: '⚙',
	editor: '✏️',
	calculator: '🧮',
	'design-system': '🎨',
};

function glyphFor(appId: string): string {
	return APP_GLYPHS[appId] ?? appId[0]?.toUpperCase() ?? '?';
}

export function DesktopIcon({ app, onLaunch }: DesktopIconProps): JSX.Element {
	const lastClickTime = useRef(0);

	function handleClick(): void {
		const now = Date.now();
		if (now - lastClickTime.current < 400) {
			if (app.canLaunch) {
				onLaunch(app);
			}
			lastClickTime.current = 0;
		} else {
			lastClickTime.current = now;
		}
	}

	function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (app.canLaunch) {
				onLaunch(app);
			}
		}
	}

	return (
		<button
			type='button'
			className={`desktop-icon${app.canLaunch ? '' : ' desktop-icon--disabled'}`}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
			title={
				app.canLaunch
					? `Double-click to open ${app.name}`
					: `Missing capabilities: ${app.missingCapabilities.join(', ')}`
			}
			aria-label={app.name}
		>
			<span className='desktop-icon-glyph' aria-hidden='true'>
				{glyphFor(app.id)}
			</span>
			<span className='desktop-icon-label'>{app.name}</span>
		</button>
	);
}
