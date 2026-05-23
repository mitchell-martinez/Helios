import { FastifyInstance } from 'fastify';
import { extname } from 'node:path';
import { z } from 'zod';
import { requireCapability } from '../middleware/capability-guard';
import
    {
		copyPath,
        createFolder,
        deletePath,
        listDirectory,
		movePath,
		readBinaryContent,
        readTextContent,
		touchPath,
		writeBinaryContent,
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

const writeBlobPayloadSchema = z.object({
	path: z.string().min(1),
	contentBase64: z.string(),
});

const copyMovePayloadSchema = z.object({
	sourcePath: z.string().min(1),
	destinationPath: z.string().min(1),
});

const touchPayloadSchema = z.object({
	path: z.string().min(1),
});

const createFolderPayloadSchema = z.object({
	path: z.string().min(1),
});

function inferMimeType(path: string): string {
	switch (extname(path).toLowerCase()) {
		case '.png':
			return 'image/png';
		case '.jpg':
		case '.jpeg':
			return 'image/jpeg';
		case '.gif':
			return 'image/gif';
		case '.webp':
			return 'image/webp';
		case '.bmp':
			return 'image/bmp';
		case '.svg':
			return 'image/svg+xml';
		default:
			return 'application/octet-stream';
	}
}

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
				userId: request.heliosContext.userId ?? 'unknown',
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
				userId: request.heliosContext.userId ?? 'unknown',
				path: parsed.data.path,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to read file',
			});
		}
	});

	app.get('/api/files/blob', { preHandler: requireCapability('filesystem.read') }, async (request, reply) => {
		const parsed = contentQuerySchema.safeParse(request.query);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid query',
				details: parsed.error.flatten(),
			});
		}

		try {
			const content = await readBinaryContent({
				userId: request.heliosContext.userId ?? 'unknown',
				path: parsed.data.path,
			});

			return {
				...content,
				mimeType: inferMimeType(content.path),
			};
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
				userId: request.heliosContext.userId ?? 'unknown',
				path: parsed.data.path,
				content: parsed.data.content,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to write file',
			});
		}
	});

	app.put('/api/files/blob', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = writeBlobPayloadSchema.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await writeBinaryContent({
				userId: request.heliosContext.userId ?? 'unknown',
				path: parsed.data.path,
				contentBase64: parsed.data.contentBase64,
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
				userId: request.heliosContext.userId ?? 'unknown',
				path: parsed.data.path,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to create folder',
			});
		}
	});

	app.post('/api/files/copy', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = copyMovePayloadSchema.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await copyPath({
				userId: request.heliosContext.userId ?? 'unknown',
				sourcePath: parsed.data.sourcePath,
				destinationPath: parsed.data.destinationPath,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to copy path',
			});
		}
	});

	app.post('/api/files/move', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = copyMovePayloadSchema.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await movePath({
				userId: request.heliosContext.userId ?? 'unknown',
				sourcePath: parsed.data.sourcePath,
				destinationPath: parsed.data.destinationPath,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to move path',
			});
		}
	});

	app.post('/api/files/touch', { preHandler: requireCapability('filesystem.write') }, async (request, reply) => {
		const parsed = touchPayloadSchema.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'Invalid payload',
				details: parsed.error.flatten(),
			});
		}

		try {
			return await touchPath({
				userId: request.heliosContext.userId ?? 'unknown',
				path: parsed.data.path,
			});
		} catch (error) {
			return reply.code(400).send({
				error: error instanceof Error ? error.message : 'Failed to touch path',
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
				userId: request.heliosContext.userId ?? 'unknown',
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
