import { designTokenSchema } from '@oneye/contracts';
import { FastifyInstance } from 'fastify';
import { requireCapability } from '../middleware/capability-guard';
import { readActiveTheme, updateActiveTheme } from '../services/theme-service';

export async function registerThemeRoutes(app: FastifyInstance): Promise<void> {
	app.get(
		'/api/theme/active',
		{ preHandler: requireCapability('theme.read') },
		async () => {
			return readActiveTheme();
		},
	);

	app.put(
		'/api/theme/active',
		{ preHandler: requireCapability('theme.write') },
		async (request, reply) => {
			const payload = designTokenSchema.safeParse(
				(request.body as { tokens?: unknown } | null)?.tokens,
			);
			if (!payload.success) {
				return reply.code(400).send({
					error: 'Invalid theme payload',
					details: payload.error.flatten(),
				});
			}

			const requestId =
				(request.headers['x-request-id'] as string | undefined) ?? request.id;
			const updated = await updateActiveTheme({
				requestId,
				actorUserId: request.oneyeContext.userId ?? 'unknown',
				tokens: payload.data,
			});

			return updated;
		},
	);
}
