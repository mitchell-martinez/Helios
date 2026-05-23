import { create } from 'zustand';

type RestorableWindowState = {
	appId: string;
	title: string;
	x: number;
	y: number;
	width: number;
	height: number;
	zIndex: number;
	minimized: boolean;
	maximized: boolean;
};

export type ProcessStatus = 'running' | 'minimized' | 'terminated';

export type WindowInstance = {
	id: string;
	processId: string;
	appId: string;
	title: string;
	createdAt: number;
	lastFocusedAt: number;
	processStatus: ProcessStatus;
	x: number;
	y: number;
	width: number;
	height: number;
	zIndex: number;
	minimized: boolean;
	maximized: boolean;
	restoreBounds: {
		x: number;
		y: number;
		width: number;
		height: number;
	} | null;
};

type ShellState = {
	windows: WindowInstance[];
	launchWindow: (appId: string, title: string) => void;
	closeWindow: (windowId: string) => void;
	focusWindow: (windowId: string) => void;
	moveWindow: (windowId: string, x: number, y: number) => void;
	resizeWindow: (windowId: string, width: number, height: number) => void;
	minimizeWindow: (windowId: string) => void;
	toggleMaximizeWindow: (windowId: string) => void;
	restoreWindow: (windowId: string) => void;
	terminateWindow: (windowId: string) => void;
	restoreWorkspaceSession: (windows: RestorableWindowState[]) => void;
};

const MIN_WINDOW_WIDTH = 360;
const MIN_WINDOW_HEIGHT = 240;

function nextZIndex(windows: WindowInstance[]): number {
	return Math.max(0, ...windows.map((windowItem) => windowItem.zIndex)) + 1;
}

export const useShellStore = create<ShellState>((set, get) => ({
	windows: [],
	launchWindow: (appId, title) => {
		const currentWindows = get().windows;
		const nextZ = nextZIndex(currentWindows);
		const now = Date.now();
		const processId = crypto.randomUUID();

		set((state) => ({
			windows: [
				...state.windows,
				{
					id: crypto.randomUUID(),
					processId,
					appId,
					title,
					createdAt: now,
					lastFocusedAt: now,
					processStatus: 'running',
					x: 80 + state.windows.length * 20,
					y: 70 + state.windows.length * 20,
					width: 840,
					height: 560,
					zIndex: nextZ,
					minimized: false,
					maximized: false,
					restoreBounds: null,
				},
			],
		}));
	},
	closeWindow: (windowId) => {
		set((state) => ({
			windows: state.windows.filter((windowItem) => windowItem.id !== windowId),
		}));
	},
	focusWindow: (windowId) => {
		const nextZ = nextZIndex(get().windows);
		const now = Date.now();
		set((state) => ({
			windows: state.windows.map((windowItem) => {
				if (windowItem.id !== windowId) {
					return windowItem;
				}

				return {
					...windowItem,
					zIndex: nextZ,
					lastFocusedAt: now,
					processStatus: 'running',
				};
			}),
		}));
	},
	moveWindow: (windowId, x, y) => {
		set((state) => ({
			windows: state.windows.map((windowItem) => {
				if (windowItem.id !== windowId || windowItem.maximized) {
					return windowItem;
				}

				return {
					...windowItem,
					x,
					y,
				};
			}),
		}));
	},
	resizeWindow: (windowId, width, height) => {
		set((state) => ({
			windows: state.windows.map((windowItem) => {
				if (windowItem.id !== windowId || windowItem.maximized) {
					return windowItem;
				}

				return {
					...windowItem,
					width: Math.max(MIN_WINDOW_WIDTH, width),
					height: Math.max(MIN_WINDOW_HEIGHT, height),
				};
			}),
		}));
	},
	minimizeWindow: (windowId) => {
		set((state) => ({
			windows: state.windows.map((windowItem) => {
				if (windowItem.id !== windowId) {
					return windowItem;
				}

				return {
					...windowItem,
					minimized: true,
					processStatus: 'minimized',
				};
			}),
		}));
	},
	toggleMaximizeWindow: (windowId) => {
		set((state) => ({
			windows: state.windows.map((windowItem) => {
				if (windowItem.id !== windowId) {
					return windowItem;
				}

				if (windowItem.maximized) {
					if (!windowItem.restoreBounds) {
						return {
							...windowItem,
							maximized: false,
						};
					}

					return {
						...windowItem,
						x: windowItem.restoreBounds.x,
						y: windowItem.restoreBounds.y,
						width: windowItem.restoreBounds.width,
						height: windowItem.restoreBounds.height,
						maximized: false,
						restoreBounds: null,
					};
				}

				return {
					...windowItem,
					restoreBounds: {
						x: windowItem.x,
						y: windowItem.y,
						width: windowItem.width,
						height: windowItem.height,
					},
					minimized: false,
					maximized: true,
					processStatus: 'running',
				};
			}),
		}));
	},
	restoreWindow: (windowId) => {
		set((state) => ({
			windows: state.windows.map((windowItem) => {
				if (windowItem.id !== windowId) {
					return windowItem;
				}

				return {
					...windowItem,
					minimized: false,
					processStatus: 'running',
				};
			}),
		}));
	},
	terminateWindow: (windowId) => {
		set((state) => ({
			windows: state.windows.filter((windowItem) => windowItem.id !== windowId),
		}));
	},
	restoreWorkspaceSession: (windows) => {
		const now = Date.now();
		const normalized = windows
			.slice()
			.sort((left, right) => left.zIndex - right.zIndex)
			.map((windowState, index) => ({
				id: crypto.randomUUID(),
				processId: crypto.randomUUID(),
				appId: windowState.appId,
				title: windowState.title,
				createdAt: now,
				lastFocusedAt: now + index,
				processStatus: windowState.minimized ? ('minimized' as const) : ('running' as const),
				x: windowState.x,
				y: windowState.y,
				width: Math.max(MIN_WINDOW_WIDTH, windowState.width),
				height: Math.max(MIN_WINDOW_HEIGHT, windowState.height),
				zIndex: Math.max(1, index + 1),
				minimized: windowState.minimized,
				maximized: windowState.maximized,
				restoreBounds: null,
			}));

		set({ windows: normalized });
	},
}));
