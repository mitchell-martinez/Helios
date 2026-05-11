import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireCapability } from '../middleware/capability-guard';
import { requireAuthenticated } from '../middleware/require-auth';
import {
	buildDiscoverableApps,
	listRegisteredApps,
} from '../services/app-registry';

export async function registerSystemRoutes(
	app: FastifyInstance,
): Promise<void> {
	app.get('/health', async () => ({ status: 'ok', service: 'oneye-server' }));

	app.get('/api/system/context', async (request) => ({
		authenticated: request.oneyeContext.authenticated,
		userId: request.oneyeContext.userId,
		username: request.oneyeContext.username,
		role: request.oneyeContext.role,
		grantedCapabilities: [...request.oneyeContext.grantedCapabilities],
	}));

	app.get('/api/system/csrf', async (_request, reply) => {
		const token = await reply.generateCsrf();
		return { csrfToken: token };
	});

	app.get(
		'/api/apps',
		{ preHandler: requireAuthenticated },
		async (request) => {
			const apps = await listRegisteredApps();
			const discoverableApps = buildDiscoverableApps(
				apps,
				request.oneyeContext.grantedCapabilities,
			);

			return {
				role: request.oneyeContext.role,
				grantedCapabilities: [...request.oneyeContext.grantedCapabilities],
				apps: discoverableApps,
			};
		},
	);

	app.post(
		'/api/apps/:appId/authorize-launch',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const paramsSchema = z.object({ appId: z.string().min(1) });
			const parsed = paramsSchema.safeParse(request.params);
			if (!parsed.success) {
				return reply.code(400).send({
					error: 'Invalid app id',
					details: parsed.error.flatten(),
				});
			}

			const apps = await listRegisteredApps();
			const appToLaunch = apps.find((app) => app.id === parsed.data.appId);
			if (!appToLaunch) {
				return reply.code(404).send({ error: 'App not found' });
			}

			const missingCapabilities = appToLaunch.capabilities.filter(
				(capability) =>
					!request.oneyeContext.grantedCapabilities.has(capability),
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
