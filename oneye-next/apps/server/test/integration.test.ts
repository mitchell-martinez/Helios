import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const testRoot = resolve(process.cwd(), '.tmp-test-runtime');
const platformStateFile = resolve(testRoot, 'platform-state.json');
const userDataRoot = resolve(testRoot, 'users');

process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.SESSION_SECRET = 'test-session-secret-with-length';
process.env.SESSION_COOKIE_NAME = 'oneye_session';
process.env.SESSION_TTL_MINUTES = '60';
process.env.PLATFORM_STATE_FILE = platformStateFile;
process.env.USER_DATA_ROOT = userDataRoot;
process.env.RATE_LIMIT_MAX = '500';

const { createServerApp } = await import('../src/app');
const { resetPlatformStoreForTests } = await import('../src/services/platform-store');

let app: FastifyInstance;

function extractSessionCookie(headerValue: string | string[] | undefined): string {
	if (!headerValue) {
		throw new Error('Expected set-cookie header');
	}

	const cookie = Array.isArray(headerValue) ? headerValue[0] : headerValue;
	return cookie.split(';')[0];
}

async function loginAndGetCookie(username: string, password: string): Promise<string> {
	const response = await app.inject({
		method: 'POST',
		url: '/api/auth/login',
		payload: {
			username,
			password,
		},
	});

	expect(response.statusCode).toBe(200);
	return extractSessionCookie(response.headers['set-cookie']);
}

beforeAll(async () => {
	await rm(testRoot, { recursive: true, force: true });
	await mkdir(testRoot, { recursive: true });
});

beforeEach(async () => {
	await rm(testRoot, { recursive: true, force: true });
	await mkdir(testRoot, { recursive: true });
	resetPlatformStoreForTests();
	app = await createServerApp({ logger: false });
	await app.ready();
});

afterEach(async () => {
	await app.close();
});

describe('server integration', () => {
	it('requires authentication for protected app listing', async () => {
		const response = await app.inject({
			method: 'GET',
			url: '/api/apps',
		});

		expect(response.statusCode).toBe(401);
		expect(response.json()).toMatchObject({ error: 'Unauthorized' });
	});

	it('enforces viewer policy restrictions across launch/theme/files', async () => {
		const viewerCookie = await loginAndGetCookie('viewer', 'viewer123!');

		const appsResponse = await app.inject({
			method: 'GET',
			url: '/api/apps',
			headers: { cookie: viewerCookie },
		});
		expect(appsResponse.statusCode).toBe(200);
		const appsPayload = appsResponse.json() as {
			apps: Array<{ id: string; canLaunch: boolean; missingCapabilities: string[] }>;
		};

		const controlApp = appsPayload.apps.find((current) => current.id === 'control');
		expect(controlApp).toBeDefined();
		expect(controlApp?.canLaunch).toBe(false);
		expect(controlApp?.missingCapabilities.length).toBeGreaterThan(0);

		const deniedLaunch = await app.inject({
			method: 'POST',
			url: '/api/apps/control/authorize-launch',
			headers: { cookie: viewerCookie },
			payload: {},
		});
		expect(deniedLaunch.statusCode).toBe(403);

		const readTheme = await app.inject({
			method: 'GET',
			url: '/api/theme/active',
			headers: { cookie: viewerCookie },
		});
		expect(readTheme.statusCode).toBe(200);

		const deniedThemeWrite = await app.inject({
			method: 'PUT',
			url: '/api/theme/active',
			headers: { cookie: viewerCookie },
			payload: {
				tokens: {
					...readTheme.json().tokens,
					themeId: 'viewer-theme',
				},
			},
		});
		expect(deniedThemeWrite.statusCode).toBe(403);

		const listFiles = await app.inject({
			method: 'GET',
			url: '/api/files',
			headers: { cookie: viewerCookie },
		});
		expect(listFiles.statusCode).toBe(200);

		const deniedWrite = await app.inject({
			method: 'PUT',
			url: '/api/files/content',
			headers: { cookie: viewerCookie },
			payload: {
				path: '/viewer-note.txt',
				content: 'viewer should not write',
			},
		});
		expect(deniedWrite.statusCode).toBe(403);
	});

	it('supports owner theme update and VFS lifecycle with traversal protection', async () => {
		const ownerCookie = await loginAndGetCookie('owner', 'owner123!');

		const currentThemeResponse = await app.inject({
			method: 'GET',
			url: '/api/theme/active',
			headers: { cookie: ownerCookie },
		});
		expect(currentThemeResponse.statusCode).toBe(200);
		const currentTheme = currentThemeResponse.json() as {
			tokens: Record<string, unknown>;
		};

		const themeUpdate = await app.inject({
			method: 'PUT',
			url: '/api/theme/active',
			headers: { cookie: ownerCookie },
			payload: {
				tokens: {
					...currentTheme.tokens,
					themeId: 'owner-theme',
				},
			},
		});
		expect(themeUpdate.statusCode).toBe(200);
		expect(themeUpdate.json()).toMatchObject({
			tokens: {
				themeId: 'owner-theme',
			},
		});

		const folderCreate = await app.inject({
			method: 'POST',
			url: '/api/files/folder',
			headers: { cookie: ownerCookie },
			payload: { path: '/docs' },
		});
		expect(folderCreate.statusCode).toBe(200);

		const writeFile = await app.inject({
			method: 'PUT',
			url: '/api/files/content',
			headers: { cookie: ownerCookie },
			payload: {
				path: '/docs/note.txt',
				content: 'hello world',
			},
		});
		expect(writeFile.statusCode).toBe(200);

		const readFile = await app.inject({
			method: 'GET',
			url: '/api/files/content?path=/docs/note.txt',
			headers: { cookie: ownerCookie },
		});
		expect(readFile.statusCode).toBe(200);
		expect(readFile.json()).toMatchObject({ content: 'hello world' });

		const listDocs = await app.inject({
			method: 'GET',
			url: '/api/files?path=/docs',
			headers: { cookie: ownerCookie },
		});
		expect(listDocs.statusCode).toBe(200);
		expect(listDocs.json()).toMatchObject({
			entries: [
				{
					name: 'note.txt',
					kind: 'file',
				},
			],
		});

		const traversalWrite = await app.inject({
			method: 'PUT',
			url: '/api/files/content',
			headers: { cookie: ownerCookie },
			payload: {
				path: '/../escape.txt',
				content: 'blocked',
			},
		});
		expect(traversalWrite.statusCode).toBe(400);

		const deleteFile = await app.inject({
			method: 'DELETE',
			url: '/api/files?path=/docs/note.txt',
			headers: { cookie: ownerCookie },
		});
		expect(deleteFile.statusCode).toBe(200);

		const readAfterDelete = await app.inject({
			method: 'GET',
			url: '/api/files/content?path=/docs/note.txt',
			headers: { cookie: ownerCookie },
		});
		expect(readAfterDelete.statusCode).toBe(400);
	});
});
