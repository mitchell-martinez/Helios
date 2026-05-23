import { z } from 'zod';

export const capabilitySchema = z.enum([
	'filesystem.read',
	'filesystem.write',
	'filesystem.share',
	'terminal.read',
	'terminal.write',
	'terminal.exec',
	'mail.read',
	'mail.send',
	'admin.users',
	'admin.groups',
	'theme.read',
	'theme.write',
	'desktop.read',
	'desktop.write',
	'bus.publish',
	'bus.subscribe',
]);

export const appManifestSchema = z.object({
	schemaVersion: z.literal('1.0.0'),
	id: z.string().regex(/^[a-z0-9-]+$/),
	name: z.string().min(1),
	version: z.string().min(1),
	entry: z.string().min(1),
	icon: z.string().optional(),
	category: z.enum([
		'system',
		'productivity',
		'communication',
		'admin',
		'media',
		'utility',
	]),
	capabilities: z.array(capabilitySchema).default([]),
	hooks: z
		.object({
			onInstall: z.string().optional(),
			onLaunch: z.string().optional(),
			onSuspend: z.string().optional(),
			onResume: z.string().optional(),
			onClose: z.string().optional(),
		})
		.optional(),
	ui: z.object({
		showInLauncher: z.boolean().default(true),
		showInTaskbar: z.boolean().default(true),
		defaultWindow: z
			.object({
				width: z.number().int().positive(),
				height: z.number().int().positive(),
				minWidth: z.number().int().positive().optional(),
				minHeight: z.number().int().positive().optional(),
			})
			.optional(),
	}),
});

export type AppCapability = z.infer<typeof capabilitySchema>;
export type AppManifest = z.infer<typeof appManifestSchema>;
