import {
	desktopShortcutSchema,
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
