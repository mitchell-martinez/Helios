import { FastifyReply, FastifyRequest } from 'fastify';

export async function requireAuthenticated(
	request: FastifyRequest,
	reply: FastifyReply,
): Promise<void> {
	if (request.oneyeContext.authenticated) {
		return;
	}

	return reply.code(401).send({
		error: 'Unauthorized',
		message: 'Authentication required',
	});
}
