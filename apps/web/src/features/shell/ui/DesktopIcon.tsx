import { type KeyboardEvent } from 'react';

type DesktopIconProps = {
	label: string;
	glyph: string;
	disabled?: boolean;
	title: string;
	onOpen: () => void;
};

export function DesktopIcon({
	label,
	glyph,
	disabled = false,
	title,
	onOpen,
}: DesktopIconProps): JSX.Element {
	function handleClick(): void {
		if (!disabled) {
			onOpen();
		}
	}

	function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (!disabled) {
				onOpen();
			}
		}
	}

	return (
		<button
			type='button'
			className={`desktop-icon${disabled ? ' desktop-icon--disabled' : ''}`}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
			title={title}
			aria-label={label}
		>
			<span className='desktop-icon-glyph' aria-hidden='true'>
				{glyph}
			</span>
			<span className='desktop-icon-label'>{label}</span>
		</button>
	);
}
