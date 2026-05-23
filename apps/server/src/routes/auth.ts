import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getPlatformStore } from '../services/platform-store';
import { env } from '../config/env';
import { requireAuthenticated } from '../middleware/require-auth';
import { loginWithPassword, logoutSession } from '../services/auth-service';

const loginPayloadSchema = z.object({
	username: z.string().min(1),
	password: z.string().min(8).max(128),
});

const updateProfilePayloadSchema = z.object({
	username: z
		.string()
		.min(3)
		.max(32)
		.regex(/^[a-zA-Z0-9._-]+$/)
		.optional(),
	displayName: z.string().min(1).max(80).optional(),
});

const updatePasswordPayloadSchema = z
	.object({
		currentPassword: z.string().min(8).max(128),
		newPassword: z.string().min(8).max(128),
	})
	.refine((value) => value.currentPassword !== value.newPassword, {
		message: 'New password must be different from current password',
		path: ['newPassword'],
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
			if (request.heliosContext.sessionId) {
				await logoutSession({
					sessionId: request.heliosContext.sessionId,
					actorUserId: request.heliosContext.userId,
					requestId,
				});
			}

			reply.clearCookie(env.SESSION_COOKIE_NAME, { path: '/' });
			return { success: true };
		},
	);

	app.get('/api/auth/me', async (request) => {
		if (!request.heliosContext.authenticated) {
			return {
				authenticated: false,
				grantedCapabilities: [],
			};
		}

		return {
			authenticated: true,
			user: {
				id: request.heliosContext.userId,
				username: request.heliosContext.username,
				displayName: request.heliosContext.displayName,
				role: request.heliosContext.role,
			},
			grantedCapabilities: [...request.heliosContext.grantedCapabilities],
		};
	});

	app.patch(
		'/api/auth/profile',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const parsedPayload = updateProfilePayloadSchema.safeParse(request.body);
			if (!parsedPayload.success) {
				return reply.code(400).send({
					error: 'Invalid payload',
					details: parsedPayload.error.flatten(),
				});
			}

			if (!parsedPayload.data.displayName && !parsedPayload.data.username) {
				return reply.code(400).send({
					error: 'Invalid payload',
					message: 'At least one field is required',
				});
			}

			const userId = request.heliosContext.userId;
			if (!userId) {
				return reply.code(401).send({
					error: 'Unauthorized',
				});
			}

			const requestId =
				(request.headers['x-request-id'] as string | undefined) ?? request.id;

			try {
				const store = await getPlatformStore();
				const profileInput: {
					userId: string;
					displayName?: string;
					username?: string;
				} = { userId };
				if (parsedPayload.data.displayName !== undefined) {
					profileInput.displayName = parsedPayload.data.displayName;
				}
				if (parsedPayload.data.username !== undefined) {
					profileInput.username = parsedPayload.data.username;
				}

				const updated = await store.updateUserProfile(profileInput);

				await store.appendAudit({
					action: 'auth.profile.update',
					status: 'success',
					actorUserId: userId,
					requestId,
					metadata: {
						displayName: updated.displayName,
						username: updated.username,
					},
				});

				return {
					success: true,
					user: {
						id: updated.id,
						username: updated.username,
						displayName: updated.displayName,
						role: updated.role,
					},
				};
			} catch (error) {
				const store = await getPlatformStore();
				await store.appendAudit({
					action: 'auth.profile.update',
					status: 'failure',
					actorUserId: userId,
					requestId,
					metadata: {
						error: error instanceof Error ? error.message : 'unknown',
					},
				});

				return reply.code(400).send({
					error:
						error instanceof Error ? error.message : 'Could not update profile',
				});
			}
		},
	);

	app.patch(
		'/api/auth/password',
		{ preHandler: requireAuthenticated },
		async (request, reply) => {
			const parsedPayload = updatePasswordPayloadSchema.safeParse(request.body);
			if (!parsedPayload.success) {
				return reply.code(400).send({
					error: 'Invalid payload',
					details: parsedPayload.error.flatten(),
				});
			}

			const userId = request.heliosContext.userId;
			if (!userId) {
				return reply.code(401).send({ error: 'Unauthorized' });
			}

			const requestId =
				(request.headers['x-request-id'] as string | undefined) ?? request.id;

			const store = await getPlatformStore();
			const user = store.findUserById(userId);
			if (!user || !store.verifyUserPassword(user, parsedPayload.data.currentPassword)) {
				await store.appendAudit({
					action: 'auth.password.update',
					status: 'failure',
					actorUserId: userId,
					requestId,
					metadata: { reason: 'invalid-current-password' },
				});
				return reply.code(400).send({
					error: 'Current password is incorrect',
				});
			}

			await store.updateUserPassword({
				userId,
				newPassword: parsedPayload.data.newPassword,
			});

			await store.appendAudit({
				action: 'auth.password.update',
				status: 'success',
				actorUserId: userId,
				requestId,
				metadata: {},
			});

			return {
				success: true,
			};
		},
	);
}
