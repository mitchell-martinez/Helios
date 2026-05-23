import { z } from 'zod';
import { AppCapability, capabilitySchema } from './plugin-manifest';

export const userRoleSchema = z.enum([
	'owner',
	'admin',
	'member',
	'viewer',
	'guest',
]);
export type UserRole = z.infer<typeof userRoleSchema>;

const roleCapabilities: Record<UserRole, AppCapability[]> = {
	owner: capabilitySchema.options,
	admin: [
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
	],
	member: [
		'filesystem.read',
		'filesystem.write',
		'mail.read',
		'mail.send',
		'theme.read',
		'desktop.read',
		'desktop.write',
		'bus.publish',
		'bus.subscribe',
	],
	viewer: [
		'filesystem.read',
		'theme.read',
		'desktop.read',
		'desktop.write',
		'bus.subscribe',
	],
	guest: [],
};

export function capabilitiesForRole(role: UserRole): AppCapability[] {
	return roleCapabilities[role];
}
