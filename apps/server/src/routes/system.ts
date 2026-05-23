import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireCapability } from '../middleware/capability-guard';
import { requireAuthenticated } from '../middleware/require-auth';
import
    {
        AppCenterServiceError,
        listAppCenterCatalog,
        listInstalledAppsForUser,
        setAppInstallationForUser,
    } from '../services/app-center-service';

const appIdParamSchema = z.object({ appId: z.string().min(1) });

function requestIdOf(request: {
	id: string;
	headers: Record<string, unknown>;
}): string {
	return typeof request.headers['x-request-id'] === 'string'
		? request.headers['x-request-id']
		: request.id;
}

export async function registerSystemRoutes(
	app: FastifyInstance,
): Promise<void> {
	app.get('/health', async () => ({ status: 'ok', service: 'helios-server' }));

	app.get('/api/system/context', async (request) => ({
		authenticated: request.heliosContext.authenticated,
		userId: request.heliosContext.userId,
		username: request.heliosContext.username,
		role: request.heliosContext.role,
		grantedCapabilities: [...request.heliosContext.grantedCapabilities],
	}));

	app.get('/api/system/csrf', async (_request, reply) => {
		const token = await reply.generateCsrf();
		return { csrfToken: token };
	});

	app.get(
		'/api/apps',
		{ preHandler: requireAuthenticated },
		async (request) => {
			const discoverableApps = await listInstalledAppsForUser({
				userId: request.heliosContext.userId ?? 'unknown',
				grantedCapabilities: request.heliosContext.grantedCapabilities,
			});

			return {
				role: request.heliosContext.role,
				grantedCapabilities: [...request.heliosContext.grantedCapabilities],
				apps: discoverableApps,
			};
		},
	);

	app.get(
		'/api/app-center/apps',
		{ preHandler: requireAuthenticated },
		async (request) => {
			const apps = await listAppCenterCatalog({
				userId: request.heliosContext.userId ?? 'unknown',
				grantedCapabilities: request.heliosContext.grantedCapabilities,
			});

			return {
				role: request.heliosContext.role,
				grantedCapabilities: [...request.heliosContext.grantedCapabilities],
				apps,
			};
		},
	);

	app.post(
		'/api/app-center/apps/:appId/install',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const parsed = appIdParamSchema.safeParse(request.params);
			if (!parsed.success) {
				return reply.code(400).send({
					error: 'Invalid app id',
					details: parsed.error.flatten(),
				});
			}

			try {
				const result = await setAppInstallationForUser({
					userId: request.heliosContext.userId ?? 'unknown',
					appId: parsed.data.appId,
					installed: true,
					requestId: requestIdOf(request),
				});

				return {
					success: true,
					...result,
				};
			} catch (error) {
				if (error instanceof AppCenterServiceError) {
					return reply.code(error.statusCode).send({ error: error.message });
				}

				return reply.code(500).send({
					error: error instanceof Error ? error.message : 'Failed to install app',
				});
			}
		},
	);

	app.delete(
		'/api/app-center/apps/:appId/install',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const parsed = appIdParamSchema.safeParse(request.params);
			if (!parsed.success) {
				return reply.code(400).send({
					error: 'Invalid app id',
					details: parsed.error.flatten(),
				});
			}

			try {
				const result = await setAppInstallationForUser({
					userId: request.heliosContext.userId ?? 'unknown',
					appId: parsed.data.appId,
					installed: false,
					requestId: requestIdOf(request),
				});

				return {
					success: true,
					...result,
				};
			} catch (error) {
				if (error instanceof AppCenterServiceError) {
					return reply.code(error.statusCode).send({ error: error.message });
				}

				return reply.code(500).send({
					error:
						error instanceof Error ? error.message : 'Failed to uninstall app',
				});
			}
		},
	);

	app.post(
		'/api/apps/:appId/authorize-launch',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const parsed = appIdParamSchema.safeParse(request.params);
			if (!parsed.success) {
				return reply.code(400).send({
					error: 'Invalid app id',
					details: parsed.error.flatten(),
				});
			}

			const catalog = await listAppCenterCatalog({
				userId: request.heliosContext.userId ?? 'unknown',
				grantedCapabilities: request.heliosContext.grantedCapabilities,
			});

			const appToLaunch = catalog.find((app) => app.id === parsed.data.appId);
			if (!appToLaunch) {
				return reply.code(404).send({ error: 'App not found' });
			}

			if (!appToLaunch.installed) {
				return reply.code(403).send({
					error: 'Forbidden',
					reason: 'App is not installed for this account',
				});
			}

			const missingCapabilities = appToLaunch.capabilities.filter(
				(capability) =>
					!request.heliosContext.grantedCapabilities.has(capability),
			);

			if (missingCapabilities.length > 0) {
				return reply.code(403).send({
					error: 'Forbidden',
					missingCapabilities,
				});
			}

			return { authorized: true, appId: appToLaunch.id };
		},
	);

	app.post(
		'/api/system/theme/preview',
		{ preHandler: requireCapability('theme.write') },
		async () => ({ status: 'ok', message: 'Theme write capability granted' }),
	);

	app.post(
		'/api/system/admin/ping',
		{ preHandler: requireCapability('admin.users') },
		async () => ({ status: 'ok', message: 'Admin capability granted' }),
	);

	app.post('/api/system/echo', async (request, reply) => {
		const payloadSchema = z.object({
			message: z.string().min(1).max(256),
		});

		const payload = payloadSchema.safeParse(request.body);
		if (!payload.success) {
			return reply
				.code(400)
				.send({ error: 'Invalid payload', details: payload.error.flatten() });
		}

		return { message: payload.data.message };
	});
}
