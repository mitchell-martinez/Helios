import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireCapability } from '../middleware/capability-guard';
import {
	createFolder,
	deletePath,
	listDirectory,
	readTextContent,
	writeTextContent,
} from '../services/vfs-service';

const listQuerySchema = z.object({
	path: z.string().optional(),
});

const contentQuerySchema = z.object({
	path: z.string().min(1),
});

const writePayloadSchema = z.object({
	path: z.string().min(1),
	content: z.string(),
});

const createFolderPayloadSchema = z.object({
	path: z.string().min(1),
});

export async function registerFileRoutes(app: FastifyInstance): Promise<void> {
	app.get('/api/files', { preHandler: requireCapability('filesystem.read') }, async (request, reply) => {
		const parsed = listQuerySchema.safeParse(request.query);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid query',
				details: parsed.error.flatten(),
			});
		}

		try {
			const directoryInput = {
				userId: request.oneyeContext.userId ?? 'unknown',
				...(parsed.data.path ? { path: parsed.data.path } : {}),
			};

			return await listDirectory({
				...directoryInput,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to list directory',
			});
		}
	});

	app.get('/api/files/content', { preHandler: requireCapability('filesystem.read') }, async (request, reply) => {
		const parsed = contentQuerySchema.safeParse(request.query);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid query',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await readTextContent({
				userId: request.oneyeContext.userId ?? 'unknown',
				path: parsed.data.path,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to read file',
			});
		}
	});

	app.put('/api/files/content', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = writePayloadSchema.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await writeTextContent({
				userId: request.oneyeContext.userId ?? 'unknown',
				path: parsed.data.path,
				content: parsed.data.content,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to write file',
			});
		}
	});

	app.post('/api/files/folder', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = createFolderPayloadSchema.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await createFolder({
				userId: request.oneyeContext.userId ?? 'unknown',
				path: parsed.data.path,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to create folder',
			});
		}
	});

	app.delete('/api/files', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = contentQuerySchema.safeParse(request.query);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid query',
				details: parsed.error.flatten(),
			});
		}

		try {
			await deletePath({
				userId: request.oneyeContext.userId ?? 'unknown',
				path: parsed.data.path,
			});
			return { success: true };
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to delete path',
			});
		}
	});
}
