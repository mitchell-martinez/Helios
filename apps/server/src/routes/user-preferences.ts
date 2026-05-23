import { userDesktopPreferencesSchema } from '@helios/contracts';
import { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { requireCapability } from '../middleware/capability-guard';
import { requireAuthenticated } from '../middleware/require-auth';
import {
	readUserPreferences,
	updateUserPreferences,
	updateUserShortcuts,
	updateUserWallpaper,
	updateUserWidgets,
} from '../services/user-preferences-service';

function badRequestFromError(error: unknown): {
	error: string;
	details?: unknown;
} {
	if (error instanceof ZodError) {
		return {
			error: 'Invalid preferences payload',
			details: error.flatten(),
		};
	}

	if (error instanceof Error) {
		return {
			error: error.message,
		};
	}

	return {
		error: 'Invalid preferences payload',
	};
}

export async function registerUserPreferencesRoutes(
	app: FastifyInstance,
): Promise<void> {
	app.get(
		'/api/user/preferences',
		{
			preHandler: [requireAuthenticated, requireCapability('desktop.read')],
		},
		async (request) => {
			return readUserPreferences(request.heliosContext.userId ?? 'unknown');
		},
	);

	app.put(
		'/api/user/preferences',
		{
			preHandler: [requireAuthenticated, requireCapability('desktop.write')],
		},
		async (request, reply) => {
			try {
				const payload = userDesktopPreferencesSchema.parse(
					(request.body as { preferences?: unknown } | null)?.preferences,
				);
				const requestId =
					(request.headers['x-request-id'] as string | undefined) ?? request.id;
				const updated = await updateUserPreferences({
					userId: request.heliosContext.userId ?? 'unknown',
					requestId,
					payload,
				});
				return updated;
			} catch (error) {
				return reply.code(400).send(badRequestFromError(error));
			}
		},
	);

	app.patch(
		'/api/user/preferences/shortcuts',
		{
			preHandler: [requireAuthenticated, requireCapability('desktop.write')],
		},
		async (request, reply) => {
			try {
				const requestId =
					(request.headers['x-request-id'] as string | undefined) ?? request.id;
				return updateUserShortcuts({
					userId: request.heliosContext.userId ?? 'unknown',
					requestId,
					shortcuts: (request.body as { shortcuts?: unknown } | null)?.shortcuts,
				});
			} catch (error) {
				return reply.code(400).send(badRequestFromError(error));
			}
		},
	);

	app.patch(
		'/api/user/preferences/widgets',
		{
			preHandler: [requireAuthenticated, requireCapability('desktop.write')],
		},
		async (request, reply) => {
			try {
				const requestId =
					(request.headers['x-request-id'] as string | undefined) ?? request.id;
				return updateUserWidgets({
					userId: request.heliosContext.userId ?? 'unknown',
					requestId,
					widgets: (request.body as { widgets?: unknown } | null)?.widgets,
				});
			} catch (error) {
				return reply.code(400).send(badRequestFromError(error));
			}
		},
	);

	app.patch(
		'/api/user/preferences/wallpaper',
		{
			preHandler: [requireAuthenticated, requireCapability('desktop.write')],
		},
		async (request, reply) => {
			try {
				const requestId =
					(request.headers['x-request-id'] as string | undefined) ?? request.id;
				return updateUserWallpaper({
					userId: request.heliosContext.userId ?? 'unknown',
					requestId,
					wallpaper: (request.body as { wallpaper?: unknown } | null)?.wallpaper,
				});
			} catch (error) {
				return reply.code(400).send(badRequestFromError(error));
			}
		},
	);
}
