import { FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';

export async function attachRequestId(
	request: FastifyRequest,
	reply: FastifyReply,
): Promise<void> {
	const requestId = request.headers['x-request-id'] ?? randomUUID();
	reply.header('x-request-id', String(requestId));
}
