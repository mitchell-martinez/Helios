import {
	CSSProperties,
	type PointerEvent as ReactPointerEvent,
	PropsWithChildren,
	useRef,
} from 'react';
import { WindowInstance } from '../model/useShellStore';

type WindowFrameProps = PropsWithChildren<{
	windowItem: WindowInstance;
	isMinimizing?: boolean;
	isClosing?: boolean;
	isRestoring?: boolean;
	minimizePullX?: number;
	minimizePullY?: number;
	onFocus: (windowId: string) => void;
	onClose: (windowId: string) => void;
	onMinimize: (windowId: string) => void;
	onToggleMaximize: (windowId: string) => void;
	onMove: (windowId: string, x: number, y: number) => void;
	onResize: (windowId: string, width: number, height: number) => void;
}>;

const MIN_WIDTH = 360;
const MIN_HEIGHT = 240;
const MAX_MOVE_OFFSET = 99999;

export function WindowFrame({
	windowItem,
	isMinimizing = false,
	isClosing = false,
	isRestoring = false,
	minimizePullX = 0,
	minimizePullY = 220,
	onFocus,
	onClose,
	onMinimize,
	onToggleMaximize,
	onMove,
	onResize,
	children,
}: WindowFrameProps): JSX.Element {
	const interactionState = useRef<
		| {
			mode: 'drag';
			startX: number;
			startY: number;
			originX: number;
			originY: number;
		}
		| {
			mode: 'resize';
			startX: number;
			startY: number;
			originWidth: number;
			originHeight: number;
		}
		| null
	>(null);

	function stopInteraction(): void {
		interactionState.current = null;
		window.removeEventListener('pointermove', handlePointerMove);
		window.removeEventListener('pointerup', stopInteraction);
		window.removeEventListener('pointercancel', stopInteraction);
	}

	function handlePointerMove(event: globalThis.PointerEvent): void {
		const interaction = interactionState.current;
		if (!interaction || windowItem.maximized) {
			return;
		}

		if (interaction.mode === 'drag') {
			const nextX = interaction.originX + (event.clientX - interaction.startX);
			const nextY = interaction.originY + (event.clientY - interaction.startY);
			onMove(windowItem.id, Math.max(-MAX_MOVE_OFFSET, nextX), Math.max(-MAX_MOVE_OFFSET, nextY));
			return;
		}

		const nextWidth = interaction.originWidth + (event.clientX - interaction.startX);
		const nextHeight = interaction.originHeight + (event.clientY - interaction.startY);
		onResize(windowItem.id, Math.max(MIN_WIDTH, nextWidth), Math.max(MIN_HEIGHT, nextHeight));
	}

	function beginDrag(event: ReactPointerEvent<HTMLButtonElement>): void {
		if (windowItem.maximized) {
			return;
		}

		event.preventDefault();
		onFocus(windowItem.id);
		interactionState.current = {
			mode: 'drag',
			startX: event.clientX,
			startY: event.clientY,
			originX: windowItem.x,
			originY: windowItem.y,
		};
		window.addEventListener('pointermove', handlePointerMove);
		window.addEventListener('pointerup', stopInteraction);
		window.addEventListener('pointercancel', stopInteraction);
	}

	function beginResize(event: ReactPointerEvent<HTMLButtonElement>): void {
		if (windowItem.maximized) {
			return;
		}

		event.preventDefault();
		onFocus(windowItem.id);
		interactionState.current = {
			mode: 'resize',
			startX: event.clientX,
			startY: event.clientY,
			originWidth: windowItem.width,
			originHeight: windowItem.height,
		};
		window.addEventListener('pointermove', handlePointerMove);
		window.addEventListener('pointerup', stopInteraction);
		window.addEventListener('pointercancel', stopInteraction);
	}

	return (
		<article
			className={`app-window${windowItem.maximized ? ' is-maximized' : ''}${isMinimizing ? ' is-minimizing' : ''}${isClosing ? ' is-closing' : ''}${isRestoring ? ' is-restoring' : ''}`}
			style={{
				left: windowItem.maximized ? 0 : windowItem.x,
				top: windowItem.maximized ? 0 : windowItem.y,
				width: windowItem.maximized ? '100%' : windowItem.width,
				height: windowItem.maximized ? '100%' : windowItem.height,
				zIndex: windowItem.zIndex,
				'--minimize-pull-x': `${minimizePullX}px`,
				'--minimize-pull-y': `${minimizePullY}px`,
			} as CSSProperties}
			onMouseDown={() => onFocus(windowItem.id)}
		>
			<header className='app-window-header'>
				<button
					type='button'
					className='window-drag-handle'
					onPointerDown={beginDrag}
					aria-label={`Drag ${windowItem.title}`}
				>
					<span>{windowItem.title}</span>
				</button>
				<div className='window-controls'>
					<button type='button' onClick={() => onMinimize(windowItem.id)}>
						−
					</button>
					<button type='button' onClick={() => onToggleMaximize(windowItem.id)}>
						{windowItem.maximized ? '❐' : '□'}
					</button>
					<button type='button' onClick={() => onClose(windowItem.id)}>
						×
					</button>
				</div>
			</header>
			<div className='window-content'>{children}</div>
			{!windowItem.maximized && (
				<button
					type='button'
					className='window-resize-handle'
					onPointerDown={beginResize}
					aria-label={`Resize ${windowItem.title}`}
				/>
			)}
		</article>
	);
}
