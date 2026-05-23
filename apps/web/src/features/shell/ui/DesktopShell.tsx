import {
	AppCapability,
	DesktopPosition,
	DesktopShortcut,
	DesktopWorkspaceWindow,
	DesignTokens,
	DiscoverableApp,
	DesktopWallpaperMode,
	UserDesktopPreferences,
} from '@helios/contracts';
import {
	CSSProperties,
	type DragEvent as ReactDragEvent,
	type MouseEvent as ReactMouseEvent,
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { apiGet, apiPatch, apiPost } from '../../../shared/api/client';
import { CalculatorPanel } from '../../apps/ui/CalculatorPanel';
import { CalendarPanel } from '../../apps/ui/CalendarPanel';
import { ClipboardManagerPanel } from '../../apps/ui/ClipboardManagerPanel';
import { EditorPanel } from '../../apps/ui/EditorPanel';
import { ImageEditorPanel } from '../../apps/ui/ImageEditorPanel';
import { NotesPanel } from '../../apps/ui/NotesPanel';
import { TaskManagerPanel } from '../../apps/ui/TaskManagerPanel';
import { TerminalPanel } from '../../apps/ui/TerminalPanel';
import { ControlCenterPanel } from '../../control/ui/ControlCenterPanel';
import { FilesAppPanel } from '../../files/ui/FilesAppPanel';
import {
	installGlobalNotificationApi,
	subscribeAppNotifications,
} from '../model/notification-stream';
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
	onUserRefresh: () => Promise<void>;
	apps: DiscoverableApp[];
	appsLoading: boolean;
	appsError: string | null;
	launchRequest: LaunchRequest | null;
};

type FileBlobResponse = {
	path: string;
	contentBase64: string;
	mimeType: string;
	sizeBytes: number;
};

type RenderedDesktopIcon = {
	id: string;
	label: string;
	glyph: string;
	disabled: boolean;
	title: string;
	position: DesktopPosition;
	onOpen: () => void;
	shortcutId?: string;
	appId?: string;
};

type DragState = {
	iconId: string;
	pointerId: number;
	startX: number;
	startY: number;
	originX: number;
	originY: number;
	moved: boolean;
};

type IconContextMenuState = {
	x: number;
	y: number;
	icon: RenderedDesktopIcon;
};

type DesktopContextMenuState = {
	x: number;
	y: number;
};

type TaskbarGroupContextMenuState = {
	x: number;
	y: number;
	group: TaskbarWindowGroup;
};

type ApplicationContextMenuState = {
	x: number;
	y: number;
	app: DiscoverableApp;
};

type ShellNotification = {
	id: string;
	message: string;
	createdAt: number;
	level: 'info' | 'error';
	read: boolean;
};

type ClipboardEntry = {
	id: string;
	text: string;
	createdAt: number;
};

type TaskbarWindowGroup = {
	appId: string;
	title: string;
	windows: Array<{
		id: string;
		title: string;
		zIndex: number;
		minimized: boolean;
	}>;
};

const ICON_GRID = {
	originX: 12,
	originY: 12,
	columnWidth: 94,
	rowHeight: 102,
};

const BUILTIN_WALLPAPER_STYLES: Record<string, string> = {
	'onyx-dunes':
		'radial-gradient(circle at 18% -12%, #2f3742 0%, #1f252f 40%, #12161d 74%, #0a0d12 100%)',
	'carbon-grid':
		'linear-gradient(135deg, rgba(21,26,33,0.95), rgba(15,18,24,0.95)), repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 28px), repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 28px)',
	'aurora-slate':
		'radial-gradient(circle at 80% 10%, rgba(130,173,212,0.22), transparent 38%), radial-gradient(circle at 20% 80%, rgba(158,205,181,0.19), transparent 34%), linear-gradient(160deg, #1a212a 0%, #10161d 70%, #0a0f14 100%)',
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
	'image-editor': '🖼️',
	'task-manager': '📊',
	'clipboard-manager': '📋',
};

const RUN_APP_ALIASES: Record<string, string[]> = {
	files: ['explorer', 'file manager'],
	terminal: ['cmd', 'shell', 'console'],
	control: ['settings', 'control centre', 'control center'],
	editor: ['text editor', 'code'],
	notes: ['memo', 'notepad'],
	calendar: ['date'],
	calculator: ['calc'],
	'task-manager': ['taskmgr', 'processes'],
	'clipboard-manager': ['clipboard', 'clip', 'pasteboard'],
};

const RUN_HISTORY_STORAGE_KEY = 'helios.run-history';
const CLIPBOARD_HISTORY_STORAGE_KEY = 'helios.clipboard-history';

const EDITOR_FILE_PATTERN = /\.(txt|md|json|ya?ml|xml|ts|tsx|js|jsx|css|scss|html?|py|sh|ini|csv)$/i;
const IMAGE_FILE_PATTERN = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

const BUILTIN_ICON_GLYPHS: Record<string, string> = {
	calculator: '🧮',
	calendar: '📅',
	notes: '📝',
	terminal: '⬛',
	settings: '⚙',
	files: '📁',
	editor: '✏️',
	'image-editor': '🖼️',
	'task-manager': '📊',
	'clipboard-manager': '📋',
	folder: '📁',
	file: '📄',
	star: '⭐',
};

function isImageFilePath(path: string): boolean {
	return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(path);
}

function appGlyph(appId: string): string {
	return APP_GLYPHS[appId] ?? appId[0]?.toUpperCase() ?? '?';
}

function glyphForShortcut(shortcut: DesktopShortcut): string {
	const iconValue = shortcut.icon?.value.toLowerCase();
	if (iconValue && BUILTIN_ICON_GLYPHS[iconValue]) {
		return BUILTIN_ICON_GLYPHS[iconValue];
	}

	if (shortcut.kind === 'app' && shortcut.appId) {
		return appGlyph(shortcut.appId);
	}

	if (shortcut.kind === 'file' && shortcut.path && isImageFilePath(shortcut.path)) {
		return '🖼️';
	}

	return shortcut.kind === 'file' ? '📄' : '⬢';
}

function defaultShortcutPosition(index: number): DesktopPosition {
	const row = index % 8;
	const column = Math.floor(index / 8);
	return {
		x: ICON_GRID.originX + column * ICON_GRID.columnWidth,
		y: ICON_GRID.originY + row * ICON_GRID.rowHeight,
	};
}

function snapToGrid(position: DesktopPosition): DesktopPosition {
	return {
		x:
			ICON_GRID.originX +
			Math.round((position.x - ICON_GRID.originX) / ICON_GRID.columnWidth) *
				ICON_GRID.columnWidth,
		y:
			ICON_GRID.originY +
			Math.round((position.y - ICON_GRID.originY) / ICON_GRID.rowHeight) *
				ICON_GRID.rowHeight,
	};
}

function clampPosition(
	position: DesktopPosition,
	canvasRect: DOMRect,
): DesktopPosition {
	const minX = 4;
	const minY = 4;
	const maxX = Math.max(minX, canvasRect.width - 88);
	const maxY = Math.max(minY, canvasRect.height - 102);
	return {
		x: Math.min(maxX, Math.max(minX, position.x)),
		y: Math.min(maxY, Math.max(minY, position.y)),
	};
}

function clampContextMenuPosition(
	x: number,
	y: number,
	estimatedWidth: number,
	estimatedHeight: number,
): { x: number; y: number } {
	const margin = 8;
	const maxX = Math.max(margin, window.innerWidth - estimatedWidth - margin);
	const maxY = Math.max(margin, window.innerHeight - estimatedHeight - margin);
	return {
		x: Math.min(maxX, Math.max(margin, x)),
		y: Math.min(maxY, Math.max(margin, y)),
	};
}

function isTypingTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}

	const tag = target.tagName.toLowerCase();
	if (tag === 'input' || tag === 'textarea' || tag === 'select') {
		return true;
	}

	return target.isContentEditable;
}

function canvasBackgroundSizing(mode: DesktopWallpaperMode): Pick<CSSProperties, 'backgroundSize' | 'backgroundPosition' | 'backgroundRepeat'> {
	switch (mode) {
		case 'fit':
			return {
				backgroundSize: 'contain',
				backgroundPosition: 'center',
				backgroundRepeat: 'no-repeat',
			};
		case 'center':
			return {
				backgroundSize: 'auto',
				backgroundPosition: 'center',
				backgroundRepeat: 'no-repeat',
			};
		case 'tile':
			return {
				backgroundSize: 'auto',
				backgroundPosition: 'top left',
				backgroundRepeat: 'repeat',
			};
		case 'fill':
		default:
			return {
				backgroundSize: 'cover',
				backgroundPosition: 'center',
				backgroundRepeat: 'no-repeat',
			};
	}
}

export function DesktopShell({
	user,
	grantedCapabilities,
	canWriteTheme,
	currentTheme,
	onThemeChange,
	onAppsChanged,
	onUserRefresh,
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
	const [desktopPreferences, setDesktopPreferences] =
		useState<UserDesktopPreferences | null>(null);
	const [wallpaperDataUrl, setWallpaperDataUrl] = useState<string | null>(null);
	const [iconPositions, setIconPositions] = useState<Record<string, DesktopPosition>>({});
	const [iconContextMenu, setIconContextMenu] =
		useState<IconContextMenuState | null>(null);
	const [desktopContextMenu, setDesktopContextMenu] =
		useState<DesktopContextMenuState | null>(null);
	const [taskbarGroupContextMenu, setTaskbarGroupContextMenu] =
		useState<TaskbarGroupContextMenuState | null>(null);
	const [applicationContextMenu, setApplicationContextMenu] =
		useState<ApplicationContextMenuState | null>(null);
	const [minimizingWindowIds, setMinimizingWindowIds] = useState<string[]>([]);
	const [closingWindowIds, setClosingWindowIds] = useState<string[]>([]);
	const [restoringWindowIds, setRestoringWindowIds] = useState<string[]>([]);
	const [notifications, setNotifications] = useState<ShellNotification[]>([]);
	const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
	const [clipboardHistory, setClipboardHistory] = useState<ClipboardEntry[]>([]);
	const [taskbarOpenCategory, setTaskbarOpenCategory] = useState<DiscoverableApp['category'] | null>(null);
	const [openGroupMenuAppId, setOpenGroupMenuAppId] = useState<string | null>(null);
	const [showMoreOpen, setShowMoreOpen] = useState(false);
	const [runDialogOpen, setRunDialogOpen] = useState(false);
	const [runDialogQuery, setRunDialogQuery] = useState('');
	const [runDialogSelection, setRunDialogSelection] = useState(0);
	const [runHistory, setRunHistory] = useState<string[]>([]);
	const [clockLabel, setClockLabel] = useState('');
	const [maxVisibleTaskbarGroups, setMaxVisibleTaskbarGroups] = useState(8);
	const canvasRef = useRef<HTMLElement | null>(null);
	const taskbarRef = useRef<HTMLElement | null>(null);
	const taskbarWindowsRef = useRef<HTMLDivElement | null>(null);
	const applicationsMenuRef = useRef<HTMLDetailsElement | null>(null);
	const runDialogInputRef = useRef<HTMLInputElement | null>(null);
	const dragStateRef = useRef<DragState | null>(null);
	const minimizeTimersRef = useRef<Record<string, number>>({});
	const closeTimersRef = useRef<Record<string, number>>({});
	const restoreTimersRef = useRef<Record<string, number>>({});
	const groupHoverTimerRef = useRef<number | null>(null);
	const showMoreHoverTimerRef = useRef<number | null>(null);
	const applicationsHoverTimerRef = useRef<number | null>(null);
	const workspacePersistTimerRef = useRef<number | null>(null);
	const hasAppliedWorkspaceRef = useRef(false);
	const lastWorkspaceSnapshotRef = useRef('');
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
		terminateWindow,
		restoreWorkspaceSession,
	} = useShellStore();

	const canReadDesktopPreferences = grantedCapabilities.includes('desktop.read');
	const canWriteDesktopPreferences = grantedCapabilities.includes('desktop.write');

	const draggableApps = useMemo(
		() =>
			apps.filter(
				(app) => !['control', 'settings', 'design-system'].includes(app.id),
			),
		[apps],
	);

	const taskbarAppsByCategory = useMemo(() => {
		return APP_CATEGORIES.map((category) => ({
			category,
			label: CATEGORY_LABELS[category],
			apps: apps.filter((app) => app.category === category),
		})).filter((group) => group.apps.length > 0);
	}, [apps]);

	const openWithApps = useMemo(
		() =>
			apps
				.filter((app) => app.canLaunch && app.id !== 'files')
				.map((app) => ({
					id: app.id,
					name: app.name,
				})),
		[apps],
	);

	const runDialogMatches = useMemo(() => {
		const normalized = runDialogQuery.trim().toLowerCase();
		const launchableApps = apps.filter((app) => app.canLaunch);

		if (!normalized) {
			const appById = new Map(launchableApps.map((app) => [app.id, app]));
			const recentApps = runHistory
				.map((appId) => appById.get(appId))
				.filter((app): app is DiscoverableApp => Boolean(app));
			const fallbackApps = launchableApps.filter(
				(app) => !recentApps.some((recent) => recent.id === app.id),
			);
			return [...recentApps, ...fallbackApps].slice(0, 8);
		}

		return launchableApps
			.filter((app) => {
				const aliases = RUN_APP_ALIASES[app.id] ?? [];
				const haystack = [app.name, app.id, ...aliases].join(' ').toLowerCase();
				return haystack.includes(normalized);
			})
			.slice(0, 8);
	}, [apps, runDialogQuery, runHistory]);

	const unreadNotificationCount = useMemo(
		() => notifications.filter((item) => !item.read).length,
		[notifications],
	);

	const taskbarWindowGroups = useMemo<TaskbarWindowGroup[]>(() => {
		const groups = new Map<string, TaskbarWindowGroup>();

		for (const windowItem of windows) {
			const existing = groups.get(windowItem.appId);
			if (!existing) {
				groups.set(windowItem.appId, {
					appId: windowItem.appId,
					title: windowItem.title,
					windows: [
						{
							id: windowItem.id,
							title: windowItem.title,
							zIndex: windowItem.zIndex,
							minimized: windowItem.minimized,
						},
					],
				});
				continue;
			}

			existing.windows.push({
				id: windowItem.id,
				title: windowItem.title,
				zIndex: windowItem.zIndex,
				minimized: windowItem.minimized,
			});
		}

		return Array.from(groups.values()).sort((left, right) => {
			const leftTopZ = Math.max(...left.windows.map((item) => item.zIndex));
			const rightTopZ = Math.max(...right.windows.map((item) => item.zIndex));
			return rightTopZ - leftTopZ;
		});
	}, [windows]);

	const visibleTaskbarGroups = useMemo(
		() => taskbarWindowGroups.slice(0, maxVisibleTaskbarGroups),
		[taskbarWindowGroups, maxVisibleTaskbarGroups],
	);

	const overflowTaskbarGroups = useMemo(
		() => taskbarWindowGroups.slice(maxVisibleTaskbarGroups),
		[taskbarWindowGroups, maxVisibleTaskbarGroups],
	);

	const desktopAppShortcuts = useMemo(() => {
		if (!desktopPreferences) {
			return [];
		}

		const appById = new Map(apps.map((app) => [app.id, app]));
		return desktopPreferences.shortcuts
			.filter((shortcut) => shortcut.kind === 'app' && shortcut.appId)
			.map((shortcut) => ({
				shortcut,
				app: appById.get(shortcut.appId ?? ''),
			}))
			.filter(
				(entry): entry is { shortcut: DesktopShortcut; app: DiscoverableApp } =>
					Boolean(entry.app),
			);
	}, [apps, desktopPreferences]);

	const desktopCanvasStyle = useMemo<CSSProperties | undefined>(() => {
		const wallpaper = desktopPreferences?.wallpaper;
		if (!wallpaper) {
			return undefined;
		}

		if (wallpaper.source === 'builtin') {
			const backgroundImage = BUILTIN_WALLPAPER_STYLES[wallpaper.value];
			if (!backgroundImage) {
				return undefined;
			}

			return {
				backgroundImage,
				...canvasBackgroundSizing(wallpaper.mode),
			};
		}

		if (!wallpaperDataUrl) {
			return undefined;
		}

		return {
			backgroundImage: `url(${wallpaperDataUrl})`,
			...canvasBackgroundSizing(wallpaper.mode),
		};
	}, [desktopPreferences, wallpaperDataUrl]);

	const renderedIcons = useMemo<RenderedDesktopIcon[]>(() => {
		if (desktopPreferences && desktopPreferences.shortcuts.length > 0) {
			const appIcons: RenderedDesktopIcon[] = desktopAppShortcuts.map(
				({ shortcut, app }) => ({
					id: shortcut.id,
					label: shortcut.label || app.name,
					glyph: glyphForShortcut(shortcut),
					disabled: !app.canLaunch,
					title: app.canLaunch
						? `Click to open ${shortcut.label || app.name}`
						: `Missing capabilities: ${app.missingCapabilities.join(', ')}`,
					position: shortcut.position,
					shortcutId: shortcut.id,
					appId: app.id,
					onOpen: () => {
						void handleLaunch(app);
					},
				}),
			);

			const fileIcons: RenderedDesktopIcon[] = desktopPreferences.shortcuts
				.filter((shortcut) => shortcut.kind === 'file' && shortcut.path)
				.map((shortcut) => ({
					id: shortcut.id,
					label: shortcut.label,
					glyph: glyphForShortcut(shortcut),
					disabled: false,
					title: `Click to open ${shortcut.label}`,
					position: shortcut.position,
					shortcutId: shortcut.id,
					onOpen: () => {
						if (!shortcut.path) {
							return;
						}
						void openPathByAssociation(shortcut.path);
					},
				}));

			return [...appIcons, ...fileIcons];
		}

		return apps.map((app, index) => ({
			id: `app-default-${app.id}`,
			label: app.name,
			glyph: appGlyph(app.id),
			disabled: !app.canLaunch,
			title: app.canLaunch
				? `Click to open ${app.name}`
				: `Missing capabilities: ${app.missingCapabilities.join(', ')}`,
			position: defaultShortcutPosition(index),
			appId: app.id,
			onOpen: () => {
				void handleLaunch(app);
			},
		}));
	}, [apps, desktopAppShortcuts, desktopPreferences]);

	useEffect(() => {
		setIconPositions((previous) => {
			const next: Record<string, DesktopPosition> = {};
			for (const icon of renderedIcons) {
				next[icon.id] = previous[icon.id] ?? icon.position;
			}
			return next;
		});
	}, [renderedIcons]);

	useEffect(() => {
		if (taskbarAppsByCategory.length === 0) {
			setTaskbarOpenCategory(null);
			return;
		}

		setTaskbarOpenCategory((current) => {
			if (
				current &&
				taskbarAppsByCategory.some((group) => group.category === current)
			) {
				return current;
			}

			return taskbarAppsByCategory[0]?.category ?? null;
		});
	}, [taskbarAppsByCategory]);

	useEffect(() => {
		const now = new Date();
		setClockLabel(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

		const timer = window.setInterval(() => {
			const next = new Date();
			setClockLabel(next.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
		}, 1000);

		return () => {
			window.clearInterval(timer);
		};
	}, []);

	useEffect(() => {
		function recomputeMaxVisibleGroups(): void {
			if (!taskbarWindowsRef.current) {
				return;
			}

			const width = taskbarWindowsRef.current.clientWidth;
			if (width <= 0) {
				setMaxVisibleTaskbarGroups(8);
				return;
			}

			const slotWidth = 128;
			const desktopMinimum = window.innerWidth < 900 ? 2 : 4;
			const maxVisible = Math.max(desktopMinimum, Math.floor(width / slotWidth));
			setMaxVisibleTaskbarGroups(maxVisible);
		}

		recomputeMaxVisibleGroups();
		window.requestAnimationFrame(recomputeMaxVisibleGroups);

		const observer =
			taskbarWindowsRef.current && 'ResizeObserver' in window
				? new ResizeObserver(() => {
					recomputeMaxVisibleGroups();
				})
				: null;

		if (observer && taskbarWindowsRef.current) {
			observer.observe(taskbarWindowsRef.current);
		}

		window.addEventListener('resize', recomputeMaxVisibleGroups);

		return () => {
			window.removeEventListener('resize', recomputeMaxVisibleGroups);
			observer?.disconnect();
		};
	}, []);

	useEffect(() => {
		const onWindowPointerDown = (event: globalThis.PointerEvent): void => {
			const target = event.target;
			if (!(target instanceof Element)) {
				setIconContextMenu(null);
				setDesktopContextMenu(null);
				setTaskbarGroupContextMenu(null);
				setApplicationContextMenu(null);
				setOpenGroupMenuAppId(null);
				setShowMoreOpen(false);
				setNotificationCenterOpen(false);
				if (applicationsMenuRef.current) {
					applicationsMenuRef.current.open = false;
				}
				return;
			}

			if (
				target.closest('.desktop-context-menu') ||
				target.closest('.desktop-icon-slot') ||
				target.closest('.taskbar-context-menu') ||
				target.closest('.notification-center') ||
				target.closest('.applications-menu--taskbar') ||
				target.closest('.taskbar-group-menu') ||
				target.closest('.taskbar-show-more-menu')
			) {
				return;
			}

			setIconContextMenu(null);
			setDesktopContextMenu(null);
			setTaskbarGroupContextMenu(null);
			setApplicationContextMenu(null);
			setOpenGroupMenuAppId(null);
			setShowMoreOpen(false);
			setNotificationCenterOpen(false);
			if (applicationsMenuRef.current) {
				applicationsMenuRef.current.open = false;
			}
		};

		const onWindowKeyDown = (event: KeyboardEvent): void => {
			if (event.altKey && event.key === 'F2') {
				event.preventDefault();
				openRunDialog();
				return;
			}

			if (runDialogOpen && event.key === 'Escape') {
				event.preventDefault();
				closeRunDialog();
				return;
			}

			if (runDialogOpen) {
				return;
			}

			if (event.key === 'Escape') {
				setIconContextMenu(null);
				setDesktopContextMenu(null);
				setTaskbarGroupContextMenu(null);
				setApplicationContextMenu(null);
				setOpenGroupMenuAppId(null);
				setShowMoreOpen(false);
				setNotificationCenterOpen(false);
				if (applicationsMenuRef.current) {
					applicationsMenuRef.current.open = false;
				}
				return;
			}

			if (isTypingTarget(event.target)) {
				return;
			}

			if (event.altKey && event.key === 'Tab') {
				event.preventDefault();
				cycleWindows(event.shiftKey);
				return;
			}

			if (event.ctrlKey && event.key === '`') {
				event.preventDefault();
				toggleDesktopVisibility();
				return;
			}

			if (event.ctrlKey && event.altKey && event.key === 'ArrowLeft') {
				event.preventDefault();
				snapActiveWindow('left');
				return;
			}

			if (event.ctrlKey && event.altKey && event.key === 'ArrowRight') {
				event.preventDefault();
				snapActiveWindow('right');
				return;
			}

			if (event.ctrlKey && event.altKey && event.key === 'ArrowUp') {
				event.preventDefault();
				maximizeActiveWindow();
				return;
			}

			if (event.ctrlKey && event.altKey && event.key === 'ArrowDown') {
				event.preventDefault();
				minimizeActiveWindow();
			}
		};

		window.addEventListener('pointerdown', onWindowPointerDown);
		window.addEventListener('keydown', onWindowKeyDown);

		return () => {
			window.removeEventListener('pointerdown', onWindowPointerDown);
			window.removeEventListener('keydown', onWindowKeyDown);
		};
	}, [runDialogOpen, windows]);

	async function persistIconPosition(
		icon: RenderedDesktopIcon,
		position: DesktopPosition,
	): Promise<void> {
		if (!desktopPreferences || !canWriteDesktopPreferences) {
			return;
		}

		let updatedShortcuts = desktopPreferences.shortcuts;

		if (icon.shortcutId) {
			updatedShortcuts = desktopPreferences.shortcuts.map((shortcut) =>
				shortcut.id === icon.shortcutId ? { ...shortcut, position } : shortcut,
			);
		} else if (icon.appId) {
			const existingForApp = desktopPreferences.shortcuts.find(
				(shortcut) => shortcut.kind === 'app' && shortcut.appId === icon.appId,
			);

			if (existingForApp) {
				updatedShortcuts = desktopPreferences.shortcuts.map((shortcut) =>
					shortcut.id === existingForApp.id ? { ...shortcut, position } : shortcut,
				);
			} else {
				updatedShortcuts = [
					...desktopPreferences.shortcuts,
					{
						id: `app-${icon.appId}`,
						kind: 'app',
						label: icon.label,
						position,
						appId: icon.appId,
					},
				];
			}
		}

		try {
			const updated = await apiPatch<UserDesktopPreferences, { shortcuts: DesktopShortcut[] }>(
				'/api/user/preferences/shortcuts',
				{ shortcuts: updatedShortcuts },
			);
			setDesktopPreferences(updated);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Unable to save desktop icon position',
			);
		}
	}

	async function addAppShortcutToDesktop(
		app: DiscoverableApp,
		position: DesktopPosition,
	): Promise<void> {
		if (!canWriteDesktopPreferences) {
			setError('You do not have permission to change desktop shortcuts.');
			return;
		}

		const baseShortcuts = desktopPreferences?.shortcuts ?? [];
		const existing = baseShortcuts.find(
			(shortcut) => shortcut.kind === 'app' && shortcut.appId === app.id,
		);

		const nextShortcuts = existing
			? baseShortcuts.map((shortcut) =>
					shortcut.id === existing.id ? { ...shortcut, position } : shortcut,
				)
			: [
					...baseShortcuts,
					{
						id: `app-${app.id}`,
						kind: 'app' as const,
						label: app.name,
						position,
						appId: app.id,
					},
				];

		try {
			const updated = await apiPatch<UserDesktopPreferences, { shortcuts: DesktopShortcut[] }>(
				'/api/user/preferences/shortcuts',
				{ shortcuts: nextShortcuts },
			);
			setDesktopPreferences(updated);
			setStatusForDesktop(`${app.name} added to desktop.`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Unable to add app shortcut to desktop',
			);
		}
	}

	function setStatusForDesktop(message: string): void {
		setError(null);
	}

	function normalizeNotificationText(message: string): string {
		return message.trim().replace(/\.+\s*$/, '');
	}

	const pushNotification = useCallback((message: string, level: 'info' | 'error' = 'info'): void => {
		const normalizedMessage = normalizeNotificationText(message);
		if (!normalizedMessage) {
			return;
		}

		setNotifications((previous) => [
			{
				id: crypto.randomUUID(),
				message: normalizedMessage,
				createdAt: Date.now(),
				level,
				read: false,
			},
			...previous,
		].slice(0, 30));
	}, []);

	function dismissNotification(notificationId: string): void {
		setNotifications((previous) =>
			previous.filter((notification) => notification.id !== notificationId),
		);
	}

	function markNotificationsRead(): void {
		setNotifications((previous) => previous.map((item) => ({ ...item, read: true })));
	}

	function clearNotifications(): void {
		setNotifications([]);
	}

	function addClipboardEntry(text: string): void {
		const trimmed = text.trim();
		if (!trimmed) {
			return;
		}

		setClipboardHistory((previous) => {
			const next = [
				{ id: crypto.randomUUID(), text: trimmed, createdAt: Date.now() },
				...previous.filter((entry) => entry.text !== trimmed),
			].slice(0, 25);

			try {
				window.localStorage.setItem(CLIPBOARD_HISTORY_STORAGE_KEY, JSON.stringify(next));
			} catch {
				// Ignore local storage failures.
			}

			return next;
		});
	}

	async function captureSystemClipboard(): Promise<void> {
		try {
			const text = await navigator.clipboard.readText();
			if (!text.trim()) {
				pushNotification('System clipboard is empty.', 'error');
				return;
			}

			addClipboardEntry(text);
			pushNotification('Captured clipboard text.');
		} catch {
			pushNotification('Clipboard read failed. Browser permissions may block access.', 'error');
		}
	}

	async function copyClipboardEntry(entry: ClipboardEntry): Promise<void> {
		try {
			await navigator.clipboard.writeText(entry.text);
			addClipboardEntry(entry.text);
			pushNotification('Copied clipboard item to system clipboard.');
		} catch {
			pushNotification('Clipboard write failed.', 'error');
		}
	}

	function clearClipboardHistory(): void {
		setClipboardHistory([]);
		try {
			window.localStorage.removeItem(CLIPBOARD_HISTORY_STORAGE_KEY);
		} catch {
			// Ignore local storage failures.
		}
		pushNotification('Clipboard history cleared.');
	}

	function associatedAppIdForPath(path: string): string | null {
		if (IMAGE_FILE_PATTERN.test(path)) {
			return 'image-editor';
		}

		if (EDITOR_FILE_PATTERN.test(path)) {
			return 'editor';
		}

		return null;
	}

	async function openPathWithApp(path: string, appId: string): Promise<void> {
		if (appId === 'image-editor') {
			await handleOpenFileInImageEditor(path);
			pushNotification(`Opened ${path} in Image Editor.`);
			return;
		}

		if (appId === 'editor') {
			await handleOpenFileInEditor(path);
			pushNotification(`Opened ${path} in Text Editor.`);
			return;
		}

		const app = apps.find((entry) => entry.id === appId);
		if (!app) {
			pushNotification(`App ${appId} is unavailable.`, 'error');
			return;
		}

		const launched = await handleLaunch(app);
		if (launched) {
			pushNotification(`Opened ${path} with ${app.name}.`);
		}
	}

	async function openPathByAssociation(path: string): Promise<void> {
		const association = associatedAppIdForPath(path);
		if (!association) {
			await handleOpenFileInEditor(path);
			pushNotification(`Opened ${path} in Text Editor.`);
			return;
		}

		await openPathWithApp(path, association);
	}

	async function removeShortcut(shortcutId: string): Promise<void> {
		if (!desktopPreferences || !canWriteDesktopPreferences) {
			return;
		}

		try {
			const updated = await apiPatch<UserDesktopPreferences, { shortcuts: DesktopShortcut[] }>(
				'/api/user/preferences/shortcuts',
				{
					shortcuts: desktopPreferences.shortcuts.filter(
						(shortcut) => shortcut.id !== shortcutId,
					),
				},
			);
			setDesktopPreferences(updated);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Unable to remove desktop shortcut',
			);
		}
	}

	function handleIconPointerDown(
		event: ReactPointerEvent<HTMLDivElement>,
		icon: RenderedDesktopIcon,
	): void {
		if (event.button !== 0) {
			return;
		}

		event.preventDefault();
		setIconContextMenu(null);
		dragStateRef.current = {
			iconId: icon.id,
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			originX: iconPositions[icon.id]?.x ?? icon.position.x,
			originY: iconPositions[icon.id]?.y ?? icon.position.y,
			moved: false,
		};
		event.currentTarget.setPointerCapture(event.pointerId);
	}

	function handleIconPointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
		const dragState = dragStateRef.current;
		if (!dragState || dragState.pointerId !== event.pointerId || !canvasRef.current) {
			return;
		}

		const deltaX = event.clientX - dragState.startX;
		const deltaY = event.clientY - dragState.startY;
		if (!dragState.moved && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
			dragState.moved = true;
		}

		const nextPosition = clampPosition(
			{
				x: Math.round(dragState.originX + deltaX),
				y: Math.round(dragState.originY + deltaY),
			},
			canvasRef.current.getBoundingClientRect(),
		);

		setIconPositions((previous) => ({
			...previous,
			[dragState.iconId]: nextPosition,
		}));
	}

	function handleIconPointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
		const dragState = dragStateRef.current;
		if (!dragState || dragState.pointerId !== event.pointerId) {
			return;
		}

		event.currentTarget.releasePointerCapture(event.pointerId);
		dragStateRef.current = null;

		const icon = renderedIcons.find((entry) => entry.id === dragState.iconId);
		if (!icon) {
			return;
		}

		if (!dragState.moved) {
			icon.onOpen();
			return;
		}

		if (!icon || !canvasRef.current) {
			return;
		}

		const livePosition = iconPositions[icon.id] ?? icon.position;
		const snappedPosition = clampPosition(
			snapToGrid(livePosition),
			canvasRef.current.getBoundingClientRect(),
		);

		setIconPositions((previous) => ({
			...previous,
			[icon.id]: snappedPosition,
		}));

		void persistIconPosition(icon, snappedPosition);
	}

	function handleIconContextMenu(
		event: ReactMouseEvent<HTMLDivElement>,
		icon: RenderedDesktopIcon,
	): void {
		event.preventDefault();
		setDesktopContextMenu(null);
			setTaskbarGroupContextMenu(null);
			setApplicationContextMenu(null);
			const nextPosition = clampContextMenuPosition(event.clientX, event.clientY, 220, 190);
		setIconContextMenu({
				x: nextPosition.x,
				y: nextPosition.y,
			icon,
		});
	}

	function handleCanvasContextMenu(event: ReactMouseEvent<HTMLElement>): void {
			const target = event.target;
			if (!(target instanceof Element)) {
				return;
			}

			if (target.closest('.desktop-icon-slot')) {
			return;
		}

		event.preventDefault();
		setIconContextMenu(null);
		setTaskbarGroupContextMenu(null);
		setApplicationContextMenu(null);
			const nextPosition = clampContextMenuPosition(event.clientX, event.clientY, 280, 360);
		setDesktopContextMenu({
				x: nextPosition.x,
				y: nextPosition.y,
		});
	}

	async function createDesktopFolder(): Promise<void> {
		const name = `New Folder ${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}`;
		try {
			await apiPost<{ path: string }, { path: string }>(
				'/api/files/directories',
				{ path: `/${name}` },
			);
			setError(null);
			pushNotification(`Created folder ${name}.`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not create folder',
			);
			pushNotification(`Could not create folder ${name}.`, 'error');
		}
	}

	async function createDesktopFile(): Promise<void> {
		const name = `New File ${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.txt`;
		try {
			await apiPost<{ path: string }, { path: string }>(
				'/api/files/files',
				{ path: `/${name}` },
			);
			setError(null);
			pushNotification(`Created file ${name}.`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not create file',
			);
			pushNotification(`Could not create file ${name}.`, 'error');
		}
	}

	function handleCanvasDragOver(event: ReactDragEvent<HTMLElement>): void {
		if (!event.dataTransfer.types.includes('text/helios-app-id')) {
			return;
		}

		event.preventDefault();
		event.dataTransfer.dropEffect = 'copy';
	}

	function handleCanvasDrop(event: ReactDragEvent<HTMLElement>): void {
		const appId = event.dataTransfer.getData('text/helios-app-id');
		if (!appId || !canvasRef.current) {
			return;
		}

		event.preventDefault();
		const app = apps.find((entry) => entry.id === appId);
		if (!app) {
			return;
		}

		const rect = canvasRef.current.getBoundingClientRect();
		const position = clampPosition(
			snapToGrid({
				x: Math.round(event.clientX - rect.left - 36),
				y: Math.round(event.clientY - rect.top - 42),
			}),
			rect,
		);

		void addAppShortcutToDesktop(app, position);
	}

	async function handleLaunch(app: DiscoverableApp): Promise<boolean> {
		try {
			await apiPost<{ authorized: boolean; appId: string }, Record<string, never>>(
				`/api/apps/${encodeURIComponent(app.id)}/authorize-launch`,
				{},
			);
			launchWindow(app.id, app.name);
			pushNotification(`Launched ${app.name}.`);
			return true;
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: `Unable to launch ${app.name}`,
			);
			pushNotification(`Unable to launch ${app.name}.`, 'error');
			return false;
		}
	}

	async function handleLaunchFromApplicationsMenu(app: DiscoverableApp): Promise<void> {
		if (applicationsMenuRef.current) {
			applicationsMenuRef.current.open = false;
		}
		setApplicationContextMenu(null);
		await handleLaunch(app);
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
		hasAppliedWorkspaceRef.current = false;
		if (workspacePersistTimerRef.current !== null) {
			window.clearTimeout(workspacePersistTimerRef.current);
			workspacePersistTimerRef.current = null;
		}
	}, [user.username]);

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

	const loadDesktopPreferences = useCallback(async (): Promise<void> => {
		if (!canReadDesktopPreferences) {
			setDesktopPreferences(null);
			setWallpaperDataUrl(null);
			return;
		}

		try {
			const preferences = await apiGet<UserDesktopPreferences>(
				'/api/user/preferences',
			);
			setDesktopPreferences(preferences);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Unable to load desktop preferences',
			);
		}
	}, [canReadDesktopPreferences]);

	useEffect(() => {
		if (!canReadDesktopPreferences) {
			setDesktopPreferences(null);
			setWallpaperDataUrl(null);
			hasAppliedWorkspaceRef.current = false;
			return;
		}

		let cancelled = false;

		async function loadPreferences(): Promise<void> {
			await loadDesktopPreferences();
			if (cancelled) {
				return;
			}
		}

		void loadPreferences();

		return () => {
			cancelled = true;
		};
	}, [canReadDesktopPreferences, loadDesktopPreferences, user.username]);

	useEffect(() => {
		const uninstallGlobalApi = installGlobalNotificationApi();
		const appNameById = new Map(apps.map((app) => [app.id, app.name]));
		const unsubscribe = subscribeAppNotifications((notification) => {
			const sourceName =
				notification.sourceAppName ??
				(notification.sourceAppId ? appNameById.get(notification.sourceAppId) : undefined) ??
				notification.sourceAppId;
			const message = sourceName
				? `[${sourceName}] ${notification.message}`
				: notification.message;
			pushNotification(message, notification.level ?? 'info');
		});

		return () => {
			unsubscribe();
			uninstallGlobalApi();
		};
	}, [apps, pushNotification]);

	useEffect(() => {
		if (
			hasAppliedWorkspaceRef.current ||
			appsLoading ||
			!desktopPreferences
		) {
			return;
		}

		const launchableAppById = new Map(
			apps.filter((app) => app.canLaunch).map((app) => [app.id, app]),
		);

		const restorableWindows =
			desktopPreferences.workspaceSession.windows.filter((windowState) =>
				launchableAppById.has(windowState.appId),
			);
		lastWorkspaceSnapshotRef.current = JSON.stringify(
			restorableWindows.map((windowState) => ({
				appId: windowState.appId,
				title: windowState.title,
				x: windowState.x,
				y: windowState.y,
				width: windowState.width,
				height: windowState.height,
				minimized: windowState.minimized,
				maximized: windowState.maximized,
				zIndex: windowState.zIndex,
			})),
		);

		if (restorableWindows.length > 0) {
			restoreWorkspaceSession(restorableWindows);
		}

		const restoredAppIds = new Set(restorableWindows.map((windowState) => windowState.appId));
		for (const appId of desktopPreferences.startupAppIds) {
			if (restoredAppIds.has(appId)) {
				continue;
			}

			const startupApp = launchableAppById.get(appId);
			if (!startupApp) {
				continue;
			}

			launchWindow(startupApp.id, startupApp.name);
		}

		hasAppliedWorkspaceRef.current = true;
	}, [
		apps,
		appsLoading,
		desktopPreferences,
		launchWindow,
		restoreWorkspaceSession,
	]);

	useEffect(() => {
		if (
			!canWriteDesktopPreferences ||
			!desktopPreferences ||
			!hasAppliedWorkspaceRef.current
		) {
			return;
		}

		const snapshot: DesktopWorkspaceWindow[] = windows.map((windowItem) => ({
			appId: windowItem.appId,
			title: windowItem.title,
			x: Math.round(windowItem.x),
			y: Math.round(windowItem.y),
			width: Math.round(windowItem.width),
			height: Math.round(windowItem.height),
			minimized: windowItem.minimized,
			maximized: windowItem.maximized,
			zIndex: Math.round(windowItem.zIndex),
		}));
		const snapshotKey = JSON.stringify(snapshot);
		if (snapshotKey === lastWorkspaceSnapshotRef.current) {
			return;
		}

		if (workspacePersistTimerRef.current !== null) {
			window.clearTimeout(workspacePersistTimerRef.current);
		}

		workspacePersistTimerRef.current = window.setTimeout(() => {
			void (async () => {
				try {
					const updated = await apiPatch<
						UserDesktopPreferences,
						{ workspaceSession: { windows: DesktopWorkspaceWindow[] } }
					>('/api/user/preferences/workspace-session', {
						workspaceSession: {
							windows: snapshot,
						},
					});
					lastWorkspaceSnapshotRef.current = snapshotKey;
					setDesktopPreferences(updated);
				} catch {
					// Persist failures should not interrupt shell interaction.
				}
			})();
			workspacePersistTimerRef.current = null;
		}, 500);

		return () => {
			if (workspacePersistTimerRef.current !== null) {
				window.clearTimeout(workspacePersistTimerRef.current);
				workspacePersistTimerRef.current = null;
			}
		};
	}, [
		canWriteDesktopPreferences,
		desktopPreferences?.workspaceSession.windows.length,
		windows,
	]);

	useEffect(() => {
		const wallpaper = desktopPreferences?.wallpaper;
		if (!wallpaper || wallpaper.source !== 'file') {
			setWallpaperDataUrl(null);
			return;
		}

		const filePath = wallpaper.value;

		let cancelled = false;

		async function loadWallpaper(): Promise<void> {
			try {
				const response = await apiGet<FileBlobResponse>(
					`/api/files/blob?path=${encodeURIComponent(filePath)}`,
				);
				if (!cancelled) {
					setWallpaperDataUrl(
						`data:${response.mimeType};base64,${response.contentBase64}`,
					);
				}
			} catch {
				if (!cancelled) {
					setWallpaperDataUrl(null);
				}
			}
		}

		void loadWallpaper();

		return () => {
			cancelled = true;
		};
	}, [desktopPreferences]);

	function toggleTaskbarCategory(category: DiscoverableApp['category']): void {
		setTaskbarOpenCategory((current) => (current === category ? null : category));
	}

	function clearGroupHoverTimer(): void {
		if (groupHoverTimerRef.current !== null) {
			window.clearTimeout(groupHoverTimerRef.current);
			groupHoverTimerRef.current = null;
		}
	}

	function clearShowMoreHoverTimer(): void {
		if (showMoreHoverTimerRef.current !== null) {
			window.clearTimeout(showMoreHoverTimerRef.current);
			showMoreHoverTimerRef.current = null;
		}
	}

	function clearApplicationsHoverTimer(): void {
		if (applicationsHoverTimerRef.current !== null) {
			window.clearTimeout(applicationsHoverTimerRef.current);
			applicationsHoverTimerRef.current = null;
		}
	}

	function scheduleOpenGroupMenu(appId: string): void {
		clearGroupHoverTimer();
		groupHoverTimerRef.current = window.setTimeout(() => {
			setOpenGroupMenuAppId(appId);
			setShowMoreOpen(false);
			groupHoverTimerRef.current = null;
		}, 2000);
	}

	function scheduleOpenShowMoreMenu(): void {
		clearShowMoreHoverTimer();
		showMoreHoverTimerRef.current = window.setTimeout(() => {
			setShowMoreOpen(true);
			setOpenGroupMenuAppId(null);
			showMoreHoverTimerRef.current = null;
		}, 2000);
	}

	function scheduleOpenApplicationsMenu(): void {
		clearApplicationsHoverTimer();
		applicationsHoverTimerRef.current = window.setTimeout(() => {
			if (applicationsMenuRef.current) {
				applicationsMenuRef.current.open = true;
			}
			applicationsHoverTimerRef.current = null;
		}, 2000);
	}

	function startRestoreAnimation(windowId: string): void {
		setRestoringWindowIds((previous) =>
			previous.includes(windowId) ? previous : [...previous, windowId],
		);

		const existing = restoreTimersRef.current[windowId];
		if (existing) {
			window.clearTimeout(existing);
		}

		restoreTimersRef.current[windowId] = window.setTimeout(() => {
			setRestoringWindowIds((previous) => previous.filter((id) => id !== windowId));
			delete restoreTimersRef.current[windowId];
		}, 220);
	}

	function taskbarPullVectorForWindow(windowItem: {
		id: string;
		appId: string;
		x: number;
		y: number;
		width: number;
		height: number;
		maximized: boolean;
	}): { x: number; y: number } {
		const canvasRect = canvasRef.current?.getBoundingClientRect();
		const windowCenterX = canvasRect
			? canvasRect.left + (windowItem.maximized ? canvasRect.width / 2 : windowItem.x + windowItem.width / 2)
			: window.innerWidth / 2;
		const windowCenterY = canvasRect
			? canvasRect.top + (windowItem.maximized ? canvasRect.height / 2 : windowItem.y + windowItem.height / 2)
			: window.innerHeight / 2;

		let targetX = window.innerWidth / 2;
		let targetY = window.innerHeight - 20;

		const taskbarButton = taskbarRef.current?.querySelector<HTMLElement>(
			`[data-taskbar-app-id="${windowItem.appId}"]`,
		);
		if (taskbarButton) {
			const rect = taskbarButton.getBoundingClientRect();
			targetX = rect.left + rect.width / 2;
			targetY = rect.top + rect.height / 2;
		} else if (taskbarRef.current) {
			const taskbarRect = taskbarRef.current.getBoundingClientRect();
			targetX = taskbarRect.left + taskbarRect.width / 2;
			targetY = taskbarRect.top + taskbarRect.height / 2;
		}

		return {
			x: Math.round(targetX - windowCenterX),
			y: Math.round(targetY - windowCenterY),
		};
	}

	function minimizeWindowAnimated(windowId: string): void {
		setMinimizingWindowIds((previous) =>
			previous.includes(windowId) ? previous : [...previous, windowId],
		);

		const existing = minimizeTimersRef.current[windowId];
		if (existing) {
			window.clearTimeout(existing);
		}

		minimizeTimersRef.current[windowId] = window.setTimeout(() => {
			minimizeWindow(windowId);
			setMinimizingWindowIds((previous) => previous.filter((id) => id !== windowId));
			delete minimizeTimersRef.current[windowId];
		}, 190);
	}

	function closeWindowAnimated(windowId: string): void {
		setClosingWindowIds((previous) =>
			previous.includes(windowId) ? previous : [...previous, windowId],
		);

		const existing = closeTimersRef.current[windowId];
		if (existing) {
			window.clearTimeout(existing);
		}

		closeTimersRef.current[windowId] = window.setTimeout(() => {
			closeWindow(windowId);
			setClosingWindowIds((previous) => previous.filter((id) => id !== windowId));
			delete closeTimersRef.current[windowId];
		}, 190);
	}

	function openRunDialog(): void {
		setRunDialogOpen(true);
		setRunDialogQuery('');
		setRunDialogSelection(0);
	}

	function closeRunDialog(): void {
		setRunDialogOpen(false);
	}

	function recordRunHistory(appId: string): void {
		setRunHistory((previous) => {
			const next = [appId, ...previous.filter((item) => item !== appId)].slice(0, 10);
			try {
				window.localStorage.setItem(RUN_HISTORY_STORAGE_KEY, JSON.stringify(next));
			} catch {
				// Local storage can be unavailable in private contexts.
			}
			return next;
		});
	}

	async function executeRunSelection(): Promise<void> {
		const selected =
			runDialogMatches[runDialogSelection] ??
			runDialogMatches[0] ??
			null;
		if (!selected) {
			return;
		}

		recordRunHistory(selected.id);
		closeRunDialog();
		await handleLaunch(selected);
	}

	function restoreAndFocusWindow(windowId: string): void {
		restoreWindow(windowId);
		startRestoreAnimation(windowId);
		focusWindow(windowId);
		setOpenGroupMenuAppId(null);
		setShowMoreOpen(false);
	}

	function handleTaskbarGroupClick(group: TaskbarWindowGroup): void {
		if (group.windows.length === 1) {
			const firstWindow = group.windows[0];
			if (firstWindow) {
				restoreAndFocusWindow(firstWindow.id);
			}
			return;
		}

		setOpenGroupMenuAppId((current) => (current === group.appId ? null : group.appId));
		setShowMoreOpen(false);
	}

	function openAllInGroup(group: TaskbarWindowGroup): void {
		const sorted = [...group.windows].sort((left, right) => left.zIndex - right.zIndex);
		for (const windowItem of sorted) {
			restoreWindow(windowItem.id);
		}
		const top = sorted[sorted.length - 1];
		if (top) {
			focusWindow(top.id);
		}
		setTaskbarGroupContextMenu(null);
	}

	function closeAllInGroup(group: TaskbarWindowGroup): void {
		for (const windowItem of group.windows) {
			closeWindowAnimated(windowItem.id);
		}
		setTaskbarGroupContextMenu(null);
		setOpenGroupMenuAppId(null);
	}

	function minimizeAllWindows(): void {
		for (const windowItem of windows) {
			if (!windowItem.minimized) {
				minimizeWindowAnimated(windowItem.id);
			}
		}
	}

	function getTopWindowId(): string | null {
		const topWindow = windows
			.filter((windowItem) => !windowItem.minimized)
			.sort((left, right) => right.zIndex - left.zIndex)[0];
		return topWindow?.id ?? null;
	}

	function snapActiveWindow(direction: 'left' | 'right'): void {
		if (!canvasRef.current) {
			return;
		}

		const topWindowId = getTopWindowId();
		if (!topWindowId) {
			return;
		}

		const activeWindow = windows.find((windowItem) => windowItem.id === topWindowId);
		if (!activeWindow) {
			return;
		}

		if (activeWindow.maximized) {
			toggleMaximizeWindow(topWindowId);
		}

		const rect = canvasRef.current.getBoundingClientRect();
		const snappedWidth = Math.max(360, Math.floor(rect.width / 2));
		const snappedHeight = Math.max(240, Math.floor(rect.height));
		const snappedX = direction === 'left' ? 0 : Math.max(0, rect.width - snappedWidth);

		moveWindow(topWindowId, snappedX, 0);
		resizeWindow(topWindowId, snappedWidth, snappedHeight);
		restoreAndFocusWindow(topWindowId);
	}

	function maximizeActiveWindow(): void {
		const topWindowId = getTopWindowId();
		if (!topWindowId) {
			return;
		}

		const activeWindow = windows.find((windowItem) => windowItem.id === topWindowId);
		if (!activeWindow) {
			return;
		}

		if (!activeWindow.maximized) {
			toggleMaximizeWindow(topWindowId);
		}
		restoreAndFocusWindow(topWindowId);
	}

	function minimizeActiveWindow(): void {
		const topWindowId = getTopWindowId();
		if (!topWindowId) {
			return;
		}

		minimizeWindowAnimated(topWindowId);
	}

	function toggleDesktopVisibility(): void {
		const hasVisibleWindows = windows.some((windowItem) => !windowItem.minimized);
		if (hasVisibleWindows) {
			minimizeAllWindows();
			return;
		}

		const sorted = [...windows].sort((left, right) => left.zIndex - right.zIndex);
		for (const windowItem of sorted) {
			restoreWindow(windowItem.id);
		}
		const top = sorted[sorted.length - 1];
		if (top) {
			focusWindow(top.id);
		}
	}

	function cycleWindows(reverse = false): void {
		if (windows.length === 0) {
			return;
		}

		const ordered = [...windows].sort((left, right) => right.zIndex - left.zIndex);
		if (ordered.length === 1) {
			const onlyWindow = ordered[0];
			if (onlyWindow) {
				restoreAndFocusWindow(onlyWindow.id);
			}
			return;
		}

		const activeIndex = ordered.findIndex((windowItem) => !windowItem.minimized);
		const startIndex = activeIndex >= 0 ? activeIndex : 0;
		const step = reverse ? -1 : 1;
		const nextIndex = (startIndex + step + ordered.length) % ordered.length;
		const nextWindow = ordered[nextIndex];
		if (nextWindow) {
			restoreAndFocusWindow(nextWindow.id);
		}
	}

	useEffect(() => {
		try {
			const raw = window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY);
			if (!raw) {
				return;
			}

			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) {
				return;
			}

			const normalized = parsed
				.filter((value): value is string => typeof value === 'string')
				.slice(0, 10);
			setRunHistory(normalized);
		} catch {
			// Ignore storage parse/load errors.
		}
	}, []);

	useEffect(() => {
		try {
			const raw = window.localStorage.getItem(CLIPBOARD_HISTORY_STORAGE_KEY);
			if (!raw) {
				return;
			}

			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) {
				return;
			}

			const normalized = parsed
				.filter(
					(value): value is ClipboardEntry =>
						typeof value === 'object' &&
						value !== null &&
						typeof (value as ClipboardEntry).id === 'string' &&
						typeof (value as ClipboardEntry).text === 'string' &&
						typeof (value as ClipboardEntry).createdAt === 'number',
				)
				.slice(0, 25);
			setClipboardHistory(normalized);
		} catch {
			// Ignore storage parse/load errors.
		}
	}, []);

	useEffect(() => {
		const onCopy = (event: ClipboardEvent): void => {
			const copiedText =
				event.clipboardData?.getData('text/plain') ??
				window.getSelection()?.toString() ??
				'';
			if (!copiedText.trim()) {
				return;
			}

			addClipboardEntry(copiedText);
		};

		window.addEventListener('copy', onCopy);
		return () => {
			window.removeEventListener('copy', onCopy);
		};
	}, []);

	useEffect(() => {
		if (!runDialogOpen) {
			return;
		}

		window.requestAnimationFrame(() => {
			runDialogInputRef.current?.focus();
			runDialogInputRef.current?.select();
		});
	}, [runDialogOpen]);

	useEffect(() => {
		if (runDialogSelection < runDialogMatches.length) {
			return;
		}

		setRunDialogSelection(0);
	}, [runDialogMatches.length, runDialogSelection]);

	useEffect(() => {
		return () => {
			clearGroupHoverTimer();
			clearShowMoreHoverTimer();
			clearApplicationsHoverTimer();
			for (const timer of Object.values(minimizeTimersRef.current)) {
				window.clearTimeout(timer);
			}
			for (const timer of Object.values(closeTimersRef.current)) {
				window.clearTimeout(timer);
			}
			for (const timer of Object.values(restoreTimersRef.current)) {
				window.clearTimeout(timer);
			}
		};
	}, []);

	return (
		<div className='desktop-shell'>
			<section
				ref={canvasRef}
				className='desktop-canvas'
				style={desktopCanvasStyle}
				onContextMenu={handleCanvasContextMenu}
				onDragOver={handleCanvasDragOver}
				onDrop={handleCanvasDrop}
			>
				{appsLoading && <p className='canvas-status'>Loading applications...</p>}
				{appsError && <p className='canvas-status error'>{appsError}</p>}
				{error && <p className='canvas-status error'>{error}</p>}
				<div className='desktop-icon-grid' aria-label='Desktop'>
					{renderedIcons.map((icon) => {
						const position = iconPositions[icon.id] ?? icon.position;
						return (
							<div
								key={icon.id}
								className='desktop-icon-slot'
								style={{
									left: `${position.x}px`,
									top: `${position.y}px`,
								}}
								onPointerDown={(event) => {
									handleIconPointerDown(event, icon);
								}}
								onPointerMove={handleIconPointerMove}
								onPointerUp={handleIconPointerUp}
								onContextMenu={(event) => {
									handleIconContextMenu(event, icon);
								}}
							>
								<DesktopIcon
									label={icon.label}
									glyph={icon.glyph}
									disabled={icon.disabled}
									title={icon.title}
									onOpen={icon.onOpen}
								/>
							</div>
						);
					})}
				</div>
				{iconContextMenu ? (
					<div
						className='desktop-context-menu'
						style={{
							left: `${iconContextMenu.x}px`,
							top: `${iconContextMenu.y}px`,
						}}
						role='menu'
					>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								setIconContextMenu(null);
								iconContextMenu.icon.onOpen();
							}}
						>
							Open
						</button>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								const index = renderedIcons.findIndex(
									(entry) => entry.id === iconContextMenu.icon.id,
								);
								const resetPosition = defaultShortcutPosition(index < 0 ? 0 : index);
								setIconPositions((previous) => ({
									...previous,
									[iconContextMenu.icon.id]: resetPosition,
								}));
								void persistIconPosition(iconContextMenu.icon, resetPosition);
								setIconContextMenu(null);
							}}
						>
							Reset Position
						</button>
						{iconContextMenu.icon.shortcutId && canWriteDesktopPreferences ? (
							<button
								type='button'
								className='desktop-context-item desktop-context-item--danger'
								onClick={() => {
									if (iconContextMenu.icon.shortcutId) {
										void removeShortcut(iconContextMenu.icon.shortcutId);
									}
									setIconContextMenu(null);
								}}
							>
								Remove From Desktop
							</button>
						) : null}
					</div>
				) : null}
				{desktopContextMenu ? (
					<div
						className='desktop-context-menu'
						style={{
							left: `${desktopContextMenu.x}px`,
							top: `${desktopContextMenu.y}px`,
						}}
						role='menu'
					>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								const settingsApp = apps.find((app) => app.id === 'control');
								if (settingsApp) {
									void handleLaunch(settingsApp);
								}
								setDesktopContextMenu(null);
							}}
						>
							Open Settings
						</button>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								void createDesktopFolder();
								setDesktopContextMenu(null);
							}}
						>
							New Folder
						</button>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								void createDesktopFile();
								setDesktopContextMenu(null);
							}}
						>
							New File
						</button>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								setDesktopContextMenu(null);
								void loadDesktopPreferences();
							}}
						>
							Refresh Desktop
						</button>
						{draggableApps.map((app) => (
							<button
								key={`ctx-${app.id}`}
								type='button'
								className='desktop-context-item'
								onClick={() => {
									if (!canvasRef.current) {
										return;
									}
									const rect = canvasRef.current.getBoundingClientRect();
									const position = clampPosition(
										snapToGrid({
											x: Math.round(desktopContextMenu.x - rect.left),
											y: Math.round(desktopContextMenu.y - rect.top),
										}),
										rect,
									);
									void addAppShortcutToDesktop(app, position);
									setDesktopContextMenu(null);
								}}
							>
								Add {app.name} to desktop
							</button>
						))}
					</div>
				) : null}
				{taskbarGroupContextMenu ? (
					<div
						className='desktop-context-menu taskbar-context-menu'
						style={{
							left: `${taskbarGroupContextMenu.x}px`,
							top: `${taskbarGroupContextMenu.y}px`,
						}}
						role='menu'
					>
						{taskbarGroupContextMenu.group.windows.length > 1 ? (
							<>
								<button
									type='button'
									className='desktop-context-item'
									onClick={() => {
										openAllInGroup(taskbarGroupContextMenu.group);
									}}
								>
									Open All
								</button>
								<button
									type='button'
									className='desktop-context-item desktop-context-item--danger'
									onClick={() => {
										closeAllInGroup(taskbarGroupContextMenu.group);
									}}
								>
									Close All
								</button>
							</>
						) : (
							<>
								<button
									type='button'
									className='desktop-context-item'
									onClick={() => {
										const first = taskbarGroupContextMenu.group.windows[0];
										if (first) {
											restoreAndFocusWindow(first.id);
										}
										setTaskbarGroupContextMenu(null);
									}}
								>
									Open
								</button>
								<button
									type='button'
									className='desktop-context-item desktop-context-item--danger'
									onClick={() => {
										const first = taskbarGroupContextMenu.group.windows[0];
										if (first) {
											closeWindowAnimated(first.id);
										}
										setTaskbarGroupContextMenu(null);
									}}
								>
									Close
								</button>
							</>
						)}
					</div>
				) : null}
				{applicationContextMenu ? (
					<div
						className='desktop-context-menu taskbar-context-menu'
						style={{
							left: `${applicationContextMenu.x}px`,
							top: `${applicationContextMenu.y}px`,
						}}
						role='menu'
					>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								void handleLaunchFromApplicationsMenu(applicationContextMenu.app);
							}}
						>
							Open
						</button>
						<button
							type='button'
							className='desktop-context-item'
							onClick={() => {
								if (!canvasRef.current) {
									return;
								}
								const rect = canvasRef.current.getBoundingClientRect();
								const position = clampPosition(
									snapToGrid({
										x: Math.round(applicationContextMenu.x - rect.left),
										y: Math.round(applicationContextMenu.y - rect.top),
									}),
									rect,
								);
								void addAppShortcutToDesktop(applicationContextMenu.app, position);
								setApplicationContextMenu(null);
							}}
						>
							Pin To Desktop
						</button>
					</div>
				) : null}
				{windows
					.filter(
						(windowItem) =>
							!windowItem.minimized ||
							minimizingWindowIds.includes(windowItem.id) ||
							closingWindowIds.includes(windowItem.id),
					)
					.map((windowItem) => {
						const pullVector = taskbarPullVectorForWindow(windowItem);
						return (
						<WindowFrame
							key={windowItem.id}
							windowItem={windowItem}
							isMinimizing={minimizingWindowIds.includes(windowItem.id)}
							isClosing={closingWindowIds.includes(windowItem.id)}
							isRestoring={restoringWindowIds.includes(windowItem.id)}
							minimizePullX={pullVector.x}
							minimizePullY={pullVector.y}
							onFocus={focusWindow}
							onClose={closeWindowAnimated}
							onMinimize={minimizeWindowAnimated}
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
									onOpenWithDefault={(path) => {
										void openPathByAssociation(path);
									}}
									onOpenWithApp={(path, appId) => {
										void openPathWithApp(path, appId);
									}}
									openWithApps={openWithApps}
								/>
							) : ['control', 'settings', 'design-system'].includes(windowItem.appId) ? (
								<ControlCenterPanel
									user={user}
									grantedCapabilities={grantedCapabilities}
									canWriteTheme={canWriteTheme}
									currentTheme={currentTheme}
									onThemeChange={onThemeChange}
									onAppsChanged={onAppsChanged}
									onUserRefresh={onUserRefresh}
									desktopPreferences={desktopPreferences}
									onDesktopPreferencesChanged={() => {
										void loadDesktopPreferences();
									}}
								/>
							) : windowItem.appId === 'editor' ? (
								<EditorPanel openRequest={editorOpenRequest} />
							) : windowItem.appId === 'calculator' ? (
								<CalculatorPanel />
							) : windowItem.appId === 'terminal' ? (
								<TerminalPanel />
							) : windowItem.appId === 'calendar' ? (
								<CalendarPanel />
							) : windowItem.appId === 'notes' ? (
								<NotesPanel />
							) : windowItem.appId === 'task-manager' ? (
								<TaskManagerPanel />
							) : windowItem.appId === 'clipboard-manager' ? (
								<ClipboardManagerPanel
									history={clipboardHistory}
									onCopyEntry={copyClipboardEntry}
									onClearHistory={clearClipboardHistory}
									onCaptureFromSystem={captureSystemClipboard}
								/>
							) : windowItem.appId === 'image-editor' ? (
								<ImageEditorPanel openRequest={imageEditorOpenRequest} />
							) : (
								<>
									<p>App id: {windowItem.appId}</p>
									<p>This app is being prepared. Check back in a moment.</p>
								</>
							)}
						</WindowFrame>
						);
					})}
			</section>
			{runDialogOpen ? (
				<div
					className='run-dialog-backdrop'
					onClick={() => {
						closeRunDialog();
					}}
				>
					<div
						className='run-dialog'
						onClick={(event) => {
							event.stopPropagation();
						}}
					>
						<p className='run-dialog-title'>Run</p>
						<p className='run-dialog-subtitle'>Launch apps quickly. Shortcut: Alt+F2. Recent apps appear first.</p>
						<form
							onSubmit={(event) => {
								event.preventDefault();
								void executeRunSelection();
							}}
						>
							<input
								ref={runDialogInputRef}
								type='text'
								className='run-dialog-input'
								placeholder='Type app name (files, terminal, settings, taskmgr...)'
								value={runDialogQuery}
								onChange={(event) => {
									setRunDialogQuery(event.currentTarget.value);
									setRunDialogSelection(0);
								}}
								onKeyDown={(event) => {
									if (event.key === 'ArrowDown') {
										event.preventDefault();
										if (runDialogMatches.length === 0) {
											return;
										}
										setRunDialogSelection(
											(current) => (current + 1) % runDialogMatches.length,
										);
									}
									if (event.key === 'ArrowUp') {
										event.preventDefault();
										if (runDialogMatches.length === 0) {
											return;
										}
										setRunDialogSelection(
											(current) =>
												(current - 1 + runDialogMatches.length) % runDialogMatches.length,
										);
									}
									if (event.key === 'Escape') {
										event.preventDefault();
										closeRunDialog();
									}
								}}
							/>
						</form>
						<div className='run-dialog-results'>
							{runDialogMatches.length > 0 ? (
								runDialogMatches.map((app, index) => (
									<button
										key={`run-${app.id}`}
										type='button'
										className={`run-dialog-item${index === runDialogSelection ? ' is-selected' : ''}`}
										onMouseEnter={() => {
											setRunDialogSelection(index);
										}}
										onClick={() => {
											setRunDialogSelection(index);
											void executeRunSelection();
										}}
									>
										<span>{app.name}</span>
										<small>{app.id}</small>
									</button>
								))
							) : (
								<p className='run-dialog-empty'>No launchable app found for this command.</p>
							)}
						</div>
					</div>
				</div>
			) : null}
			<footer ref={taskbarRef} className='taskbar'>
				<div className='taskbar-left'>
					<button
						type='button'
						className='taskbar-item taskbar-run-trigger'
						onClick={() => {
							openRunDialog();
						}}
						title='Open Run (Alt+F2)'
					>
						Run
					</button>
					<details
						ref={applicationsMenuRef}
						className='applications-menu applications-menu--taskbar'
						onMouseEnter={() => {
							scheduleOpenApplicationsMenu();
						}}
						onMouseLeave={() => {
							clearApplicationsHoverTimer();
						}}
					>
						<summary>Applications</summary>
						<div className='applications-menu-panel'>
							{appsLoading && (
								<p className='applications-menu-empty'>Loading applications...</p>
							)}
							{appsError && (
								<p className='applications-menu-empty error'>{appsError}</p>
							)}
							{!appsLoading && !appsError && taskbarAppsByCategory.length === 0 && (
								<p className='applications-menu-empty'>No applications available.</p>
							)}
							{taskbarAppsByCategory.length > 0 && (
								<ul className='applications-category-list'>
									{taskbarAppsByCategory.map((group) => {
										const isOpen = taskbarOpenCategory === group.category;

										return (
											<li
												key={group.category}
												className={`applications-category${isOpen ? ' is-open' : ''}`}
											>
												<button
													type='button'
													className='applications-category-trigger'
													onClick={() => toggleTaskbarCategory(group.category)}
													aria-expanded={isOpen}
												>
													<span>{group.label}</span>
													<span className='applications-submenu-caret'>▸</span>
												</button>
												{isOpen && (
													<ul className='applications-submenu-list'>
														{group.apps.map((app) => (
															<li key={app.id}>
																<button
																	type='button'
																	className='applications-menu-item'
																	disabled={!app.canLaunch}
																	onClick={() => {
																		void handleLaunchFromApplicationsMenu(app);
																	}}
																	onContextMenu={(event) => {
																		event.preventDefault();
																		setTaskbarGroupContextMenu(null);
																		const nextPosition = clampContextMenuPosition(
																			event.clientX,
																			event.clientY,
																			210,
																			120,
																		);
																		setApplicationContextMenu({
																			x: nextPosition.x,
																			y: nextPosition.y,
																			app,
																		});
																	}}
																	title={
																		app.canLaunch
																			? `Open ${app.name}`
																			: `Missing capabilities: ${app.missingCapabilities.join(', ')}`
																	}
																>
																	<span>{app.name}</span>
																	{!app.canLaunch && <small>Restricted</small>}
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

				<div className='taskbar-center'>
					{windows.length === 0 ? <span>No apps open yet</span> : null}
					<div className='taskbar-windows' ref={taskbarWindowsRef}>
						{visibleTaskbarGroups.map((group) => {
							const hasOpenInstance = group.windows.some((entry) => !entry.minimized);
							const sortedInstances = [...group.windows].sort((left, right) => right.zIndex - left.zIndex);

							return (
								<div key={group.appId} className='taskbar-group'>
									<button
										type='button'
										className={`taskbar-item${hasOpenInstance ? '' : ' is-minimized'}`}
										data-taskbar-app-id={group.appId}
										onMouseEnter={() => {
											if (group.windows.length > 1) {
												scheduleOpenGroupMenu(group.appId);
											}
										}}
										onMouseLeave={() => {
											clearGroupHoverTimer();
										}}
										onClick={() => {
											handleTaskbarGroupClick(group);
											setTaskbarGroupContextMenu(null);
										}}
										onContextMenu={(event) => {
											event.preventDefault();
											setApplicationContextMenu(null);
											const nextPosition = clampContextMenuPosition(
												event.clientX,
												event.clientY,
												220,
												150,
											);
											setTaskbarGroupContextMenu({
												x: nextPosition.x,
												y: nextPosition.y,
												group,
											});
										}}
									>
										<span>{group.title}</span>
										{group.windows.length > 1 && (
											<small className='taskbar-count'>{group.windows.length}</small>
										)}
									</button>
									{openGroupMenuAppId === group.appId && group.windows.length > 1 && (
										<div className='taskbar-group-menu'>
											{sortedInstances.map((instance, index) => (
												<button
													key={instance.id}
													type='button'
													className='taskbar-group-menu-item'
													onClick={() => restoreAndFocusWindow(instance.id)}
												>
													<span>{group.windows.length > 1 ? `${group.title} ${index + 1}` : group.title}</span>
													{instance.minimized ? <small>Minimized</small> : <small>Open</small>}
												</button>
											))}
										</div>
									)}
								</div>
							);
						})}

						{overflowTaskbarGroups.length > 0 && (
							<div className='taskbar-show-more'>
								<button
									type='button'
									className='taskbar-item taskbar-show-more-trigger'
									onMouseEnter={() => {
										scheduleOpenShowMoreMenu();
									}}
									onMouseLeave={() => {
										clearShowMoreHoverTimer();
									}}
									onClick={() => {
										setShowMoreOpen((current) => !current);
										setOpenGroupMenuAppId(null);
									}}
								>
									Show More ({overflowTaskbarGroups.length})
								</button>
								{showMoreOpen && (
									<div className='taskbar-show-more-menu'>
										{overflowTaskbarGroups.map((group) => {
											const topInstance = [...group.windows].sort(
												(left, right) => right.zIndex - left.zIndex,
											)[0];

											if (!topInstance) {
												return null;
											}

											return (
												<button
													key={`overflow-${group.appId}`}
													type='button'
													className='taskbar-group-menu-item'
													data-taskbar-app-id={group.appId}
													onClick={() => restoreAndFocusWindow(topInstance.id)}
														onContextMenu={(event) => {
															event.preventDefault();
															setApplicationContextMenu(null);
															const nextPosition = clampContextMenuPosition(
																event.clientX,
																event.clientY,
																220,
																150,
															);
															setTaskbarGroupContextMenu({
																x: nextPosition.x,
																y: nextPosition.y,
																group,
															});
														}}
												>
													<span>{group.title}</span>
													{group.windows.length > 1 ? <small>{group.windows.length} windows</small> : null}
												</button>
											);
										})}
									</div>
								)}
							</div>
						)}
					</div>
				</div>

				<div className='taskbar-right'>
					<div className='notification-center'>
						<button
							type='button'
							className='taskbar-item notification-center-trigger'
							onClick={() => {
								setNotificationCenterOpen((current) => {
									const next = !current;
									if (next) {
										markNotificationsRead();
									}
									return next;
								});
							}}
							title='Notifications'
						>
							Notifications
							{unreadNotificationCount > 0 ? (
								<small className='taskbar-count'>{unreadNotificationCount}</small>
							) : null}
						</button>
						{notificationCenterOpen ? (
							<div className='notification-center-panel'>
								<div className='notification-center-head'>
									<strong>Notification Center</strong>
									<button type='button' onClick={clearNotifications}>
										Clear
									</button>
								</div>
								{notifications.length === 0 ? (
									<p className='notification-center-empty'>No notifications yet.</p>
								) : (
									<ul className='notification-center-list'>
										{notifications.map((item) => (
											<li key={item.id} className={`notification-center-item is-${item.level}`}>
												<div className='notification-center-item-head'>
													<p>{item.message}</p>
													<button
														type='button'
														className='notification-dismiss-button'
														onClick={() => {
															dismissNotification(item.id);
														}}
														title='Dismiss notification'
													>
														x
													</button>
												</div>
												<small>{new Date(item.createdAt).toLocaleTimeString()}</small>
											</li>
										))}
									</ul>
								)}
							</div>
						) : null}
					</div>
					<button type='button' className='taskbar-show-desktop' onClick={toggleDesktopVisibility} title='Show Desktop (Ctrl+`), Snap with Ctrl+Alt+Arrows'>
						▭
					</button>
					<span className='taskbar-clock'>{clockLabel}</span>
				</div>
			</footer>
		</div>
	);
}
