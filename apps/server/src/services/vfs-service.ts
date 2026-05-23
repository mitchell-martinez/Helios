import {
	cp,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	stat,
	utimes,
	writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { env } from '../config/env';

type VfsEntry = {
	name: string;
	path: string;
	kind: 'file' | 'directory';
	size: number;
	modifiedAt: string;
};

function normalizeRelativePath(inputPath?: string): string {
	if (!inputPath || inputPath === '/' || inputPath.trim() === '') {
		return '';
	}

	const cleaned = inputPath.replace(/\\/g, '/').replace(/^\/+/, '');
	const segments = cleaned.split('/').filter(Boolean);

	for (const segment of segments) {
		if (segment === '.' || segment === '..') {
			throw new Error('Invalid path');
		}
	}

	return segments.join('/');
}

function getUserRoot(userId: string): string {
	return resolve(env.USER_DATA_ROOT, userId);
}

function resolveUserPath(userId: string, inputPath?: string): string {
	const userRoot = getUserRoot(userId);
	const relativePath = normalizeRelativePath(inputPath);
	const resolvedPath = resolve(userRoot, relativePath);

	if (!resolvedPath.startsWith(userRoot)) {
		throw new Error('Path traversal detected');
	}

	return resolvedPath;
}

export function resolveAbsoluteUserPath(userId: string, inputPath?: string): string {
	return resolveUserPath(userId, inputPath);
}

function toRelativePath(userId: string, absolutePath: string): string {
	const userRoot = getUserRoot(userId);
	if (!absolutePath.startsWith(userRoot)) {
		throw new Error('Unexpected file outside user root');
	}

	const relative = absolutePath.slice(userRoot.length).replace(/\\/g, '/');
	return relative.startsWith('/') ? relative : `/${relative}`;
}

export async function ensureUserRoot(userId: string): Promise<void> {
	await mkdir(getUserRoot(userId), { recursive: true });
}

export async function listDirectory(input: {
	userId: string;
	path?: string;
}): Promise<{ path: string; entries: VfsEntry[] }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	const currentStat = await stat(absolutePath);
	if (!currentStat.isDirectory()) {
		throw new Error('Target path is not a directory');
	}

	const names = await readdir(absolutePath);
	const entries = await Promise.all(
		names.map(async (name) => {
			const fullPath = join(absolutePath, name);
			const fileStat = await stat(fullPath);
			return {
				name,
				path: toRelativePath(input.userId, fullPath),
				kind: fileStat.isDirectory() ? 'directory' : 'file',
				size: fileStat.size,
				modifiedAt: fileStat.mtime.toISOString(),
			} satisfies VfsEntry;
		}),
	);

	entries.sort((left, right) => {
		if (left.kind !== right.kind) {
			return left.kind === 'directory' ? -1 : 1;
		}
		return left.name.localeCompare(right.name);
	});

	return {
		path: toRelativePath(input.userId, absolutePath),
		entries,
	};
}

export async function readTextContent(input: {
	userId: string;
	path: string;
}): Promise<{ path: string; content: string }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	const fileStat = await stat(absolutePath);
	if (!fileStat.isFile()) {
		throw new Error('Target path is not a file');
	}

	return {
		path: toRelativePath(input.userId, absolutePath),
		content: await readFile(absolutePath, 'utf8'),
	};
}

export async function readBinaryContent(input: {
	userId: string;
	path: string;
}): Promise<{ path: string; contentBase64: string; sizeBytes: number }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	const fileStat = await stat(absolutePath);
	if (!fileStat.isFile()) {
		throw new Error('Target path is not a file');
	}

	const buffer = await readFile(absolutePath);
	return {
		path: toRelativePath(input.userId, absolutePath),
		contentBase64: buffer.toString('base64'),
		sizeBytes: buffer.byteLength,
	};
}

export async function writeTextContent(input: {
	userId: string;
	path: string;
	content: string;
}): Promise<{ path: string }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	await mkdir(dirname(absolutePath), { recursive: true });
	await writeFile(absolutePath, input.content, 'utf8');
	return {
		path: toRelativePath(input.userId, absolutePath),
	};
}

export async function writeBinaryContent(input: {
	userId: string;
	path: string;
	contentBase64: string;
}): Promise<{ path: string; sizeBytes: number }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	await mkdir(dirname(absolutePath), { recursive: true });

	const normalizedBase64 = input.contentBase64.replace(/\s+/g, '');
	let binary: Buffer;
	try {
		binary = Buffer.from(normalizedBase64, 'base64');
	} catch {
		throw new Error('Invalid binary payload');
	}

	if (
		normalizedBase64.length > 0 &&
		binary.toString('base64').replace(/=+$/, '') !==
			normalizedBase64.replace(/=+$/, '')
	) {
		throw new Error('Invalid binary payload');
	}

	await writeFile(absolutePath, binary);
	return {
		path: toRelativePath(input.userId, absolutePath),
		sizeBytes: binary.byteLength,
	};
}

export async function createFolder(input: {
	userId: string;
	path: string;
}): Promise<{ path: string }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	await mkdir(absolutePath, { recursive: true });
	return {
		path: toRelativePath(input.userId, absolutePath),
	};
}

export async function deletePath(input: {
	userId: string;
	path: string;
}): Promise<void> {
	await ensureUserRoot(input.userId);
	const normalized = normalizeRelativePath(input.path);
	if (!normalized) {
		throw new Error('Cannot delete user root');
	}

	const absolutePath = resolveUserPath(input.userId, normalized);
	await rm(absolutePath, { recursive: true, force: false });
}

export async function copyPath(input: {
	userId: string;
	sourcePath: string;
	destinationPath: string;
}): Promise<{ path: string }> {
	await ensureUserRoot(input.userId);
	const sourceAbsolutePath = resolveUserPath(input.userId, input.sourcePath);
	const sourceStat = await stat(sourceAbsolutePath);
	const destinationAbsolutePath = resolveUserPath(
		input.userId,
		input.destinationPath,
	);

	await mkdir(dirname(destinationAbsolutePath), { recursive: true });
	await cp(sourceAbsolutePath, destinationAbsolutePath, {
		recursive: sourceStat.isDirectory(),
		force: false,
		errorOnExist: true,
	});

	return {
		path: toRelativePath(input.userId, destinationAbsolutePath),
	};
}

export async function movePath(input: {
	userId: string;
	sourcePath: string;
	destinationPath: string;
}): Promise<{ path: string }> {
	await ensureUserRoot(input.userId);
	const sourceAbsolutePath = resolveUserPath(input.userId, input.sourcePath);
	await stat(sourceAbsolutePath);

	const destinationAbsolutePath = resolveUserPath(
		input.userId,
		input.destinationPath,
	);
	await mkdir(dirname(destinationAbsolutePath), { recursive: true });
	await rename(sourceAbsolutePath, destinationAbsolutePath);

	return {
		path: toRelativePath(input.userId, destinationAbsolutePath),
	};
}

export async function touchPath(input: {
	userId: string;
	path: string;
}): Promise<{ path: string }> {
	await ensureUserRoot(input.userId);
	const absolutePath = resolveUserPath(input.userId, input.path);
	await mkdir(dirname(absolutePath), { recursive: true });

	const now = new Date();
	try {
		await utimes(absolutePath, now, now);
	} catch {
		await writeFile(absolutePath, '', 'utf8');
	}

	return {
		path: toRelativePath(input.userId, absolutePath),
	};
}
