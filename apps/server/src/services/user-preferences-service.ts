import {
	desktopShortcutSchema,
	desktopWorkspaceSessionSchema,
	desktopWidgetSchema,
	desktopWallpaperSchema,
	UserDesktopPreferences,
	userDesktopPreferencesSchema,
} from '@helios/contracts';
import { z } from 'zod';
import { getPlatformStore } from './platform-store';

function createDefaultPreferences(): UserDesktopPreferences {
	return {
		shortcuts: [],
		widgets: [],
		wallpaper: null,
		startupAppIds: [],
		workspaceSession: {
			windows: [],
		},
		updatedAt: new Date().toISOString(),
	};
}

function withUpdatedAt(
	preferences: Omit<UserDesktopPreferences, 'updatedAt'>,
): UserDesktopPreferences {
	return userDesktopPreferencesSchema.parse({
		...preferences,
		updatedAt: new Date().toISOString(),
	});
}

export async function readUserPreferences(
	userId: string,
): Promise<UserDesktopPreferences> {
	const store = await getPlatformStore();
	const current = store.getUserPreferences(userId);
	if (!current) {
		return createDefaultPreferences();
	}

	return userDesktopPreferencesSchema.parse(current);
}

export async function updateUserPreferences(input: {
	userId: string;
	requestId: string;
	payload: UserDesktopPreferences;
}): Promise<UserDesktopPreferences> {
	const store = await getPlatformStore();
	const next = withUpdatedAt({
		shortcuts: input.payload.shortcuts,
		widgets: input.payload.widgets,
		wallpaper: input.payload.wallpaper,
		startupAppIds: input.payload.startupAppIds,
		workspaceSession: input.payload.workspaceSession,
	});
	await store.setUserPreferences({
		userId: input.userId,
		preferences: next,
	});
	await store.appendAudit({
		action: 'desktop.preferences.update',
		status: 'success',
		actorUserId: input.userId,
		requestId: input.requestId,
		metadata: {
			shortcutCount: next.shortcuts.length,
			widgetCount: next.widgets.length,
			hasWallpaper: next.wallpaper !== null,
			startupAppCount: next.startupAppIds.length,
			workspaceWindowCount: next.workspaceSession.windows.length,
		},
	});

	return next;
}

export async function updateUserShortcuts(input: {
	userId: string;
	requestId: string;
	shortcuts: unknown;
}): Promise<UserDesktopPreferences> {
	const shortcuts = z.array(desktopShortcutSchema).parse(input.shortcuts);
	const current = await readUserPreferences(input.userId);
	return updateUserPreferences({
		userId: input.userId,
		requestId: input.requestId,
		payload: {
			...current,
			shortcuts,
		},
	});
}

export async function updateUserWidgets(input: {
	userId: string;
	requestId: string;
	widgets: unknown;
}): Promise<UserDesktopPreferences> {
	const widgets = z.array(desktopWidgetSchema).parse(input.widgets);
	const current = await readUserPreferences(input.userId);
	return updateUserPreferences({
		userId: input.userId,
		requestId: input.requestId,
		payload: {
			...current,
			widgets,
		},
	});
}

export async function updateUserWallpaper(input: {
	userId: string;
	requestId: string;
	wallpaper: unknown;
}): Promise<UserDesktopPreferences> {
	const wallpaper = desktopWallpaperSchema.nullable().parse(input.wallpaper);
	const current = await readUserPreferences(input.userId);
	return updateUserPreferences({
		userId: input.userId,
		requestId: input.requestId,
		payload: {
			...current,
			wallpaper,
		},
	});
}

export async function updateUserStartupApps(input: {
	userId: string;
	requestId: string;
	appIds: unknown;
}): Promise<UserDesktopPreferences> {
	const appIds = z.array(z.string().min(1).max(128)).parse(input.appIds);
	const current = await readUserPreferences(input.userId);
	return updateUserPreferences({
		userId: input.userId,
		requestId: input.requestId,
		payload: {
			...current,
			startupAppIds: appIds,
		},
	});
}

export async function updateUserWorkspaceSession(input: {
	userId: string;
	requestId: string;
	workspaceSession: unknown;
}): Promise<UserDesktopPreferences> {
	const workspaceSession = desktopWorkspaceSessionSchema.parse(
		input.workspaceSession,
	);
	const current = await readUserPreferences(input.userId);
	return updateUserPreferences({
		userId: input.userId,
		requestId: input.requestId,
		payload: {
			...current,
			workspaceSession,
		},
	});
}
