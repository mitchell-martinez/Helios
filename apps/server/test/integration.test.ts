import type { FastifyInstance } from 'fastify';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const testRoot = resolve(process.cwd(), '.tmp-test-runtime');
const platformStateFile = resolve(testRoot, 'platform-state.json');
const userDataRoot = resolve(testRoot, 'users');

process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.SESSION_SECRET = 'test-session-secret-with-length';
process.env.SESSION_COOKIE_NAME = 'helios_session';
process.env.SESSION_TTL_MINUTES = '60';
process.env.PLATFORM_STATE_FILE = platformStateFile;
process.env.USER_DATA_ROOT = userDataRoot;
process.env.RATE_LIMIT_MAX = '500';

const { createServerApp } = await import('../src/app');
const { resetPlatformStoreForTests } = await import('../src/services/platform-store');
const { resetTerminalServiceForTests } = await import(
	'../src/services/terminal-service'
);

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
	resetTerminalServiceForTests();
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

		const catalogResponse = await app.inject({
			method: 'GET',
			url: '/api/app-center/apps',
		});

		expect(catalogResponse.statusCode).toBe(401);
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

		const deniedTerminalSession = await app.inject({
			method: 'POST',
			url: '/api/terminal/sessions',
			headers: { cookie: viewerCookie },
			payload: {},
		});
		expect(deniedTerminalSession.statusCode).toBe(403);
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

		const imageBase64 = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString(
			'base64',
		);
		const writeBlob = await app.inject({
			method: 'PUT',
			url: '/api/files/blob',
			headers: { cookie: ownerCookie },
			payload: {
				path: '/docs/pixel.png',
				contentBase64: imageBase64,
			},
		});
		expect(writeBlob.statusCode).toBe(200);

		const readBlob = await app.inject({
			method: 'GET',
			url: '/api/files/blob?path=/docs/pixel.png',
			headers: { cookie: ownerCookie },
		});
		expect(readBlob.statusCode).toBe(200);
		expect(readBlob.json()).toMatchObject({
			path: '/docs/pixel.png',
			contentBase64: imageBase64,
			mimeType: 'image/png',
			sizeBytes: 8,
		});

		const readFile = await app.inject({
			method: 'GET',
			url: '/api/files/content?path=/docs/note.txt',
			headers: { cookie: ownerCookie },
		});
		expect(readFile.statusCode).toBe(200);
		expect(readFile.json()).toMatchObject({ content: 'hello world' });

		const touchFile = await app.inject({
			method: 'POST',
			url: '/api/files/touch',
			headers: { cookie: ownerCookie },
			payload: {
				path: '/docs/scratch.log',
			},
		});
		expect(touchFile.statusCode).toBe(200);
		expect(touchFile.json()).toMatchObject({ path: '/docs/scratch.log' });

		const copyFile = await app.inject({
			method: 'POST',
			url: '/api/files/copy',
			headers: { cookie: ownerCookie },
			payload: {
				sourcePath: '/docs/note.txt',
				destinationPath: '/docs/note-copy.txt',
			},
		});
		expect(copyFile.statusCode).toBe(200);
		expect(copyFile.json()).toMatchObject({ path: '/docs/note-copy.txt' });

		const moveFile = await app.inject({
			method: 'POST',
			url: '/api/files/move',
			headers: { cookie: ownerCookie },
			payload: {
				sourcePath: '/docs/note-copy.txt',
				destinationPath: '/docs/archive/note-moved.txt',
			},
		});
		expect(moveFile.statusCode).toBe(200);
		expect(moveFile.json()).toMatchObject({ path: '/docs/archive/note-moved.txt' });

		const readMovedFile = await app.inject({
			method: 'GET',
			url: '/api/files/content?path=/docs/archive/note-moved.txt',
			headers: { cookie: ownerCookie },
		});
		expect(readMovedFile.statusCode).toBe(200);
		expect(readMovedFile.json()).toMatchObject({ content: 'hello world' });

		const copyDirectory = await app.inject({
			method: 'POST',
			url: '/api/files/copy',
			headers: { cookie: ownerCookie },
			payload: {
				sourcePath: '/docs/archive',
				destinationPath: '/docs/archive-copy',
			},
		});
		expect(copyDirectory.statusCode).toBe(200);
		expect(copyDirectory.json()).toMatchObject({ path: '/docs/archive-copy' });

		const readCopiedDirectoryFile = await app.inject({
			method: 'GET',
			url: '/api/files/content?path=/docs/archive-copy/note-moved.txt',
			headers: { cookie: ownerCookie },
		});
		expect(readCopiedDirectoryFile.statusCode).toBe(200);
		expect(readCopiedDirectoryFile.json()).toMatchObject({ content: 'hello world' });

		const moveDirectory = await app.inject({
			method: 'POST',
			url: '/api/files/move',
			headers: { cookie: ownerCookie },
			payload: {
				sourcePath: '/docs/archive-copy',
				destinationPath: '/docs/archive-relocated',
			},
		});
		expect(moveDirectory.statusCode).toBe(200);
		expect(moveDirectory.json()).toMatchObject({ path: '/docs/archive-relocated' });

		const readMovedDirectoryFile = await app.inject({
			method: 'GET',
			url: '/api/files/content?path=/docs/archive-relocated/note-moved.txt',
			headers: { cookie: ownerCookie },
		});
		expect(readMovedDirectoryFile.statusCode).toBe(200);
		expect(readMovedDirectoryFile.json()).toMatchObject({ content: 'hello world' });

		const listDocs = await app.inject({
			method: 'GET',
			url: '/api/files?path=/docs',
			headers: { cookie: ownerCookie },
		});
		expect(listDocs.statusCode).toBe(200);
		const listDocsPayload = listDocs.json() as {
			entries: Array<{ name: string; kind: 'file' | 'directory' }>;
		};
		expect(listDocsPayload.entries).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					name: 'note.txt',
					kind: 'file',
				}),
			]),
		);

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

		const traversalBlobWrite = await app.inject({
			method: 'PUT',
			url: '/api/files/blob',
			headers: { cookie: ownerCookie },
			payload: {
				path: '/../escape.bin',
				contentBase64: imageBase64,
			},
		});
		expect(traversalBlobWrite.statusCode).toBe(400);

		const traversalMove = await app.inject({
			method: 'POST',
			url: '/api/files/move',
			headers: { cookie: ownerCookie },
			payload: {
				sourcePath: '/docs/archive/note-moved.txt',
				destinationPath: '/../escape.txt',
			},
		});
		expect(traversalMove.statusCode).toBe(400);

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

	it('creates terminal session and executes secure shell commands', async () => {
		const ownerCookie = await loginAndGetCookie('owner', 'owner123!');

		const createSession = await app.inject({
			method: 'POST',
			url: '/api/terminal/sessions',
			headers: { cookie: ownerCookie },
			payload: {},
		});
		expect(createSession.statusCode).toBe(200);

		const sessionPayload = createSession.json() as {
			session: { id: string };
		};
		expect(sessionPayload.session.id).toBeTruthy();

		async function execute(command: string): Promise<void> {
			const response = await app.inject({
				method: 'POST',
				url: `/api/terminal/sessions/${sessionPayload.session.id}/execute`,
				headers: { cookie: ownerCookie },
				payload: { command },
			});

			expect(response.statusCode).toBe(200);
		}

		await execute('mkdir workspace && cd workspace && write note.txt hello helios');
		await execute('cat note.txt | wc -w');
		await execute('export TARGET=world && echo hello-$TARGET');
		await execute('false && echo should-not-print');
		await execute('cat note.txt | grep helios');

		const readOutput = await app.inject({
			method: 'GET',
			url: `/api/terminal/sessions/${sessionPayload.session.id}/output?cursor=0`,
			headers: { cookie: ownerCookie },
		});
		expect(readOutput.statusCode).toBe(200);

		const outputPayload = readOutput.json() as {
			events: Array<{ kind: string; text: string }>;
		};
		const outputText = outputPayload.events
			.map((event) => event.text)
			.join('\n');
		const outputOnlyText = outputPayload.events
			.filter((event) => event.kind === 'output')
			.map((event) => event.text)
			.join('\n');

		expect(
			outputPayload.events.some((event) => event.kind === 'output' && event.text === '2'),
		).toBe(true);
		expect(outputText).toContain('hello-world');
		expect(outputText).toContain('hello helios');
		expect(outputOnlyText).not.toContain('should-not-print');

		const closeSession = await app.inject({
			method: 'DELETE',
			url: `/api/terminal/sessions/${sessionPayload.session.id}`,
			headers: { cookie: ownerCookie },
		});
		expect(closeSession.statusCode).toBe(200);
	});

	it('supports app center install and uninstall workflow', async () => {
		const ownerCookie = await loginAndGetCookie('owner', 'owner123!');

		const catalogBefore = await app.inject({
			method: 'GET',
			url: '/api/app-center/apps',
			headers: { cookie: ownerCookie },
		});
		expect(catalogBefore.statusCode).toBe(200);

		const catalogPayload = catalogBefore.json() as {
			apps: Array<{ id: string; installed: boolean }>;
		};
		const calculatorBefore = catalogPayload.apps.find(
			(appEntry) => appEntry.id === 'calculator',
		);
		expect(calculatorBefore?.installed).toBe(true);

		const uninstallResponse = await app.inject({
			method: 'DELETE',
			url: '/api/app-center/apps/calculator/install',
			headers: { cookie: ownerCookie },
		});
		expect(uninstallResponse.statusCode).toBe(200);

		const appsAfterUninstall = await app.inject({
			method: 'GET',
			url: '/api/apps',
			headers: { cookie: ownerCookie },
		});
		expect(appsAfterUninstall.statusCode).toBe(200);

		const appsAfterUninstallPayload = appsAfterUninstall.json() as {
			apps: Array<{ id: string }>;
		};
		expect(
			appsAfterUninstallPayload.apps.some(
				(appEntry) => appEntry.id === 'calculator',
			),
		).toBe(false);

		const deniedLaunch = await app.inject({
			method: 'POST',
			url: '/api/apps/calculator/authorize-launch',
			headers: { cookie: ownerCookie },
			payload: {},
		});
		expect(deniedLaunch.statusCode).toBe(403);

		const installResponse = await app.inject({
			method: 'POST',
			url: '/api/app-center/apps/calculator/install',
			headers: { cookie: ownerCookie },
			payload: {},
		});
		expect(installResponse.statusCode).toBe(200);

		const appsAfterInstall = await app.inject({
			method: 'GET',
			url: '/api/apps',
			headers: { cookie: ownerCookie },
		});
		expect(appsAfterInstall.statusCode).toBe(200);

		const appsAfterInstallPayload = appsAfterInstall.json() as {
			apps: Array<{ id: string }>;
		};
		expect(
			appsAfterInstallPayload.apps.some(
				(appEntry) => appEntry.id === 'calculator',
			),
		).toBe(true);
	});

	it('stores desktop preferences per user and supports targeted patch updates', async () => {
		const ownerCookie = await loginAndGetCookie('owner', 'owner123!');
		const adminCookie = await loginAndGetCookie('admin', 'admin123!');

		const ownerDefaults = await app.inject({
			method: 'GET',
			url: '/api/user/preferences',
			headers: { cookie: ownerCookie },
		});
		expect(ownerDefaults.statusCode).toBe(200);
		expect(ownerDefaults.json()).toMatchObject({
			shortcuts: [],
			widgets: [],
			wallpaper: null,
		});

		const ownerPut = await app.inject({
			method: 'PUT',
			url: '/api/user/preferences',
			headers: { cookie: ownerCookie },
			payload: {
				preferences: {
					shortcuts: [
						{
							id: 'shortcut-app-calculator',
							kind: 'app',
							label: 'Calc',
							appId: 'calculator',
							position: { x: 48, y: 60 },
							icon: {
								source: 'builtin',
								value: 'calculator',
							},
						},
					],
					widgets: [
						{
							id: 'widget-clock-1',
							type: 'clock',
							x: 640,
							y: 40,
							width: 260,
							height: 160,
							settings: {},
						},
					],
					wallpaper: {
						source: 'builtin',
						value: 'onyx-dunes',
						mode: 'fill',
					},
					updatedAt: new Date().toISOString(),
				},
			},
		});
		expect(ownerPut.statusCode).toBe(200);
		expect(ownerPut.json()).toMatchObject({
			shortcuts: [
				{
					id: 'shortcut-app-calculator',
					appId: 'calculator',
				},
			],
			wallpaper: {
				value: 'onyx-dunes',
			},
		});

		const ownerPatchShortcuts = await app.inject({
			method: 'PATCH',
			url: '/api/user/preferences/shortcuts',
			headers: { cookie: ownerCookie },
			payload: {
				shortcuts: [
					{
						id: 'shortcut-file-readme',
						kind: 'file',
						label: 'Readme',
						path: '/docs/readme.txt',
						position: { x: 120, y: 120 },
					},
				],
			},
		});
		expect(ownerPatchShortcuts.statusCode).toBe(200);
		expect(ownerPatchShortcuts.json()).toMatchObject({
			shortcuts: [
				{
					id: 'shortcut-file-readme',
					path: '/docs/readme.txt',
				},
			],
			widgets: [
				{
					id: 'widget-clock-1',
				},
			],
		});

		const ownerPatchWallpaper = await app.inject({
			method: 'PATCH',
			url: '/api/user/preferences/wallpaper',
			headers: { cookie: ownerCookie },
			payload: {
				wallpaper: null,
			},
		});
		expect(ownerPatchWallpaper.statusCode).toBe(200);
		expect(ownerPatchWallpaper.json()).toMatchObject({ wallpaper: null });

		const adminStillDefault = await app.inject({
			method: 'GET',
			url: '/api/user/preferences',
			headers: { cookie: adminCookie },
		});
		expect(adminStillDefault.statusCode).toBe(200);
		expect(adminStillDefault.json()).toMatchObject({
			shortcuts: [],
			widgets: [],
			wallpaper: null,
		});
	});
});
