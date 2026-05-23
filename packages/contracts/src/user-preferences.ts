import { z } from 'zod';

export const desktopWallpaperModeSchema = z.enum([
	'fill',
	'fit',
	'center',
	'tile',
]);
export type DesktopWallpaperMode = z.infer<typeof desktopWallpaperModeSchema>;

export const desktopWallpaperSourceSchema = z.enum(['builtin', 'file']);
export type DesktopWallpaperSource = z.infer<typeof desktopWallpaperSourceSchema>;

export const desktopWallpaperSchema = z.object({
	source: desktopWallpaperSourceSchema,
	value: z.string().min(1).max(512),
	mode: desktopWallpaperModeSchema,
});
export type DesktopWallpaper = z.infer<typeof desktopWallpaperSchema>;

export const desktopPositionSchema = z.object({
	x: z.number().int(),
	y: z.number().int(),
});
export type DesktopPosition = z.infer<typeof desktopPositionSchema>;

export const desktopShortcutKindSchema = z.enum(['app', 'file']);
export type DesktopShortcutKind = z.infer<typeof desktopShortcutKindSchema>;

export const desktopIconSourceSchema = z.object({
	source: z.enum(['builtin', 'file']),
	value: z.string().min(1).max(512),
});
export type DesktopIconSource = z.infer<typeof desktopIconSourceSchema>;

export const desktopShortcutSchema = z
	.object({
		id: z.string().min(1).max(128),
		kind: desktopShortcutKindSchema,
		label: z.string().min(1).max(80),
		position: desktopPositionSchema,
		appId: z.string().min(1).max(128).optional(),
		path: z.string().min(1).max(2048).optional(),
		icon: desktopIconSourceSchema.optional(),
	})
	.superRefine((shortcut, context) => {
		if (shortcut.kind === 'app' && !shortcut.appId) {
			context.addIssue({
				code: z.ZodIssueCode.custom,
				message: 'appId is required for app shortcuts',
				path: ['appId'],
			});
		}

		if (shortcut.kind === 'file' && !shortcut.path) {
			context.addIssue({
				code: z.ZodIssueCode.custom,
				message: 'path is required for file shortcuts',
				path: ['path'],
			});
		}
	});
export type DesktopShortcut = z.infer<typeof desktopShortcutSchema>;

export const desktopWidgetTypeSchema = z.enum([
	'clock',
	'weather',
	'sticky',
	'calculator',
	'calendar',
]);
export type DesktopWidgetType = z.infer<typeof desktopWidgetTypeSchema>;

export const desktopWidgetSchema = z.object({
	id: z.string().min(1).max(128),
	type: desktopWidgetTypeSchema,
	x: z.number().int(),
	y: z.number().int(),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	settings: z.record(z.string(), z.unknown()).default({}),
});
export type DesktopWidget = z.infer<typeof desktopWidgetSchema>;

export const desktopWorkspaceWindowSchema = z.object({
	appId: z.string().min(1).max(128),
	title: z.string().min(1).max(120),
	x: z.number().int(),
	y: z.number().int(),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	minimized: z.boolean().default(false),
	maximized: z.boolean().default(false),
	zIndex: z.number().int().nonnegative().default(0),
});
export type DesktopWorkspaceWindow = z.infer<typeof desktopWorkspaceWindowSchema>;

export const desktopWorkspaceSessionSchema = z.object({
	windows: z.array(desktopWorkspaceWindowSchema).default([]),
});
export type DesktopWorkspaceSession = z.infer<typeof desktopWorkspaceSessionSchema>;

export const userDesktopPreferencesSchema = z.object({
	shortcuts: z.array(desktopShortcutSchema).default([]),
	widgets: z.array(desktopWidgetSchema).default([]),
	wallpaper: desktopWallpaperSchema.nullable().default(null),
	startupAppIds: z.array(z.string().min(1).max(128)).default([]),
	workspaceSession: desktopWorkspaceSessionSchema.default({ windows: [] }),
	updatedAt: z.string(),
});
export type UserDesktopPreferences = z.infer<
	typeof userDesktopPreferencesSchema
>;