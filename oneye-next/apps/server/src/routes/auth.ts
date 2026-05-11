import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../config/env';
import { requireAuthenticated } from '../middleware/require-auth';
import { loginWithPassword, logoutSession } from '../services/auth-service';

const loginPayloadSchema = z.object({
	username: z.string().min(1),
	password: z.string().min(8).max(128),
});

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
	app.post('/api/auth/login', async (request, reply) => {
		const parsedPayload = loginPayloadSchema.safeParse(request.body);
		if (!parsedPayload.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsedPayload.error.flatten(),
			});
		}

		const requestId =
			(request.headers['x-request-id'] as string | undefined) ?? request.id;
		const result = await loginWithPassword({
			username: parsedPayload.data.username,
			password: parsedPayload.data.password,
			requestId,
		});

		if (!result) {
			return reply.code(401).send({
				error: 'Unauthorized',
				message: 'Invalid username or password',
			});
		}

		reply.setCookie(env.SESSION_COOKIE_NAME, result.sessionId, {
			path: '/',
			httpOnly: true,
			sameSite: 'strict',
			secure: env.NODE_ENV === 'production',
			maxAge: env.SESSION_TTL_MINUTES * 60,
		});

		return {
			authenticated: true,
			user: {
				id: result.identity.userId,
				username: result.identity.username,
				displayName: result.identity.displayName,
				role: result.identity.role,
			},
			grantedCapabilities: result.identity.grantedCapabilities,
		};
	});

	app.post(
		'/api/auth/logout',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const requestId =
				(request.headers['x-request-id'] as string | undefined) ?? request.id;
			if (request.oneyeContext.sessionId) {
				await logoutSession({
					sessionId: request.oneyeContext.sessionId,
					actorUserId: request.oneyeContext.userId,
					requestId,
				});
			}

			reply.clearCookie(env.SESSION_COOKIE_NAME, { path: '/' });
			return { success: true };
		},
	);

	app.get('/api/auth/me', async (request) => {
		if (!request.oneyeContext.authenticated) {
			return {
				authenticated: false,
				grantedCapabilities: [],
			};
		}

		return {
			authenticated: true,
			user: {
				id: request.oneyeContext.userId,
				username: request.oneyeContext.username,
				displayName: request.oneyeContext.displayName,
				role: request.oneyeContext.role,
			},
			grantedCapabilities: [...request.oneyeContext.grantedCapabilities],
		};
	});
}
