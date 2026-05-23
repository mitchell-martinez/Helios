import { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { env } from '../config/env';
import { requireCapability } from '../middleware/capability-guard';
import
    {
        TerminalServiceError,
        closeTerminalSession,
        createTerminalSession,
        executeTerminalCommand,
        readTerminalOutput,
        subscribeTerminalOutput,
    } from '../services/terminal-service';

const sessionParamsSchema = z.object({
	sessionId: z.string().uuid(),
});

const executePayloadSchema = z.object({
	command: z.string().min(1).max(env.TERMINAL_MAX_COMMAND_LENGTH),
});

const outputQuerySchema = z.object({
	cursor: z.coerce.number().int().min(0).optional(),
	limit: z.coerce.number().int().positive().optional(),
});

const streamQuerySchema = z.object({
	cursor: z.coerce.number().int().min(0).optional(),
});

function requestIdentity(request: {
	id: string;
	headers: Record<string, unknown>;
	heliosContext: {
		userId: string | null;
		username: string | null;
	};
}): { requestId: string; userId: string; username: string } {
	const requestId =
		typeof request.headers['x-request-id'] === 'string'
			? request.headers['x-request-id']
			: request.id;

	const userId = request.heliosContext.userId;
	if (!userId) {
		throw new TerminalServiceError(401, 'Authentication required');
	}

	return {
		requestId,
		userId,
		username: request.heliosContext.username ?? userId,
	};
}

function sendTerminalError(reply: FastifyReply, error: unknown): FastifyReply {
	if (error instanceof TerminalServiceError) {
		return reply.code(error.statusCode).send({ error: error.message });
	}

	if (error instanceof Error) {
		return reply.code(400).send({ error: error.message });
	}

	return reply.code(500).send({ error: 'Unexpected terminal error' });
}

export async function registerTerminalRoutes(app: FastifyInstance): Promise<void> {
	app.post(
		'/api/terminal/sessions',
		{ preHandler: requireCapability('terminal.exec') },
		async (request, reply) => {
			try {
				const identity = requestIdentity(request);
				return await createTerminalSession(identity);
			} catch (error) {
				return sendTerminalError(reply, error);
			}
		},
	);

	app.get(
		'/api/terminal/sessions/:sessionId/output',
		{ preHandler: requireCapability('terminal.read') },
		async (request, reply) => {
			const params = sessionParamsSchema.safeParse(request.params);
			if (!params.success) {
				return reply.code(400).send({
					error: 'Invalid session id',
					details: params.error.flatten(),
				});
			}

			const query = outputQuerySchema.safeParse(request.query);
			if (!query.success) {
				return reply.code(400).send({
					error: 'Invalid output query',
					details: query.error.flatten(),
				});
			}

			try {
				const identity = requestIdentity(request);
				const outputInput = {
					userId: identity.userId,
					sessionId: params.data.sessionId,
					...(typeof query.data.cursor === 'number'
						? { cursor: query.data.cursor }
						: {}),
					...(typeof query.data.limit === 'number'
						? { limit: query.data.limit }
						: {}),
				};

				return readTerminalOutput({
					...outputInput,
				});
			} catch (error) {
				return sendTerminalError(reply, error);
			}
		},
	);

	app.get(
		'/api/terminal/sessions/:sessionId/stream',
		{ preHandler: requireCapability('terminal.read') },
		async (request, reply) => {
			const params = sessionParamsSchema.safeParse(request.params);
			if (!params.success) {
				return reply.code(400).send({
					error: 'Invalid session id',
					details: params.error.flatten(),
				});
			}

			const query = streamQuerySchema.safeParse(request.query);
			if (!query.success) {
				return reply.code(400).send({
					error: 'Invalid stream query',
					details: query.error.flatten(),
				});
			}

			let unsubscribe: (() => void) | null = null;
			let keepAlive: NodeJS.Timeout | null = null;

			const cleanup = (): void => {
				if (keepAlive) {
					clearInterval(keepAlive);
					keepAlive = null;
				}

				if (unsubscribe) {
					unsubscribe();
					unsubscribe = null;
				}
			};

			try {
				const identity = requestIdentity(request);

				reply.hijack();
				reply.raw.statusCode = 200;
				reply.raw.setHeader('Content-Type', 'text/event-stream');
				reply.raw.setHeader('Cache-Control', 'no-cache, no-transform');
				reply.raw.setHeader('Connection', 'keep-alive');
				reply.raw.setHeader('X-Accel-Buffering', 'no');
				reply.raw.write('retry: 1500\n\n');

				const safeWrite = (chunk: string): void => {
					if (!reply.raw.writableEnded) {
						reply.raw.write(chunk);
					}
				};

				unsubscribe = subscribeTerminalOutput({
					userId: identity.userId,
					sessionId: params.data.sessionId,
					...(typeof query.data.cursor === 'number'
						? { cursor: query.data.cursor }
						: {}),
					onPayload: (payload) => {
						safeWrite(
							`event: terminal.output\ndata: ${JSON.stringify(payload)}\n\n`,
						);

						if (payload.closed) {
							cleanup();
							if (!reply.raw.writableEnded) {
								reply.raw.end();
							}
						}
					},
				});

				keepAlive = setInterval(() => {
					safeWrite(': keepalive\n\n');
				}, 15000);

				request.raw.on('close', () => {
					cleanup();
				});

				return reply;
			} catch (error) {
				cleanup();
				if (reply.raw.writableEnded) {
					return reply;
				}

				if (error instanceof TerminalServiceError) {
					reply.raw.statusCode = error.statusCode;
					reply.raw.end(
						JSON.stringify({
							error: error.message,
						}),
					);
					return reply;
				}

				reply.raw.statusCode = 500;
				reply.raw.end(
					JSON.stringify({
						error:
							error instanceof Error
								? error.message
								: 'Unexpected terminal stream error',
					}),
				);
				return reply;
			}
		},
	);

	app.post(
		'/api/terminal/sessions/:sessionId/execute',
		{ preHandler: requireCapability('terminal.write') },
		async (request, reply) => {
			const params = sessionParamsSchema.safeParse(request.params);
			if (!params.success) {
				return reply.code(400).send({
					error: 'Invalid session id',
					details: params.error.flatten(),
				});
			}

			const payload = executePayloadSchema.safeParse(request.body);
			if (!payload.success) {
				return reply.code(400).send({
					error: 'Invalid command payload',
					details: payload.error.flatten(),
				});
			}

			try {
				const identity = requestIdentity(request);
				return await executeTerminalCommand({
					userId: identity.userId,
					sessionId: params.data.sessionId,
					command: payload.data.command,
					requestId: identity.requestId,
				});
			} catch (error) {
				return sendTerminalError(reply, error);
			}
		},
	);

	app.delete(
		'/api/terminal/sessions/:sessionId',
		{ preHandler: requireCapability('terminal.exec') },
		async (request, reply) => {
			const params = sessionParamsSchema.safeParse(request.params);
			if (!params.success) {
				return reply.code(400).send({
					error: 'Invalid session id',
					details: params.error.flatten(),
				});
			}

			try {
				const identity = requestIdentity(request);
				return await closeTerminalSession({
					userId: identity.userId,
					sessionId: params.data.sessionId,
					requestId: identity.requestId,
				});
			} catch (error) {
				return sendTerminalError(reply, error);
			}
		},
	);
}
