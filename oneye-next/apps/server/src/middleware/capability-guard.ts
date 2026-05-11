import { AppCapability } from '@oneye/contracts';
import { FastifyReply, FastifyRequest } from 'fastify';
import { getPlatformStore } from '../services/platform-store';

export function requireCapability(capability: AppCapability) {
	return async function capabilityGuard(
		request: FastifyRequest,
		reply: FastifyReply,
	): Promise<void> {
		const requestId =
			(request.headers['x-request-id'] as string | undefined) ?? request.id;
		const store = await getPlatformStore();

		if (!request.oneyeContext.authenticated) {
			await store.appendAudit({
				action: `capability.${capability}`,
				status: 'denied',
				actorUserId: null,
				requestId,
				metadata: { reason: 'unauthenticated' },
			});

			return reply.code(401).send({
				error: 'Unauthorized',
				message: 'Authentication required',
			});
		}

		if (!request.oneyeContext.grantedCapabilities.has(capability)) {
			await store.appendAudit({
				action: `capability.${capability}`,
				status: 'denied',
				actorUserId: request.oneyeContext.userId,
				requestId,
				metadata: { role: request.oneyeContext.role },
			});

			return reply.code(403).send({
				error: 'Forbidden',
				reason: `Missing capability: ${capability}`,
				role: request.oneyeContext.role,
			});
		}

		return Promise.resolve();
	};
}
