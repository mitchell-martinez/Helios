import
    {
        DesignTokens,
		UserDesktopPreferences,
		userDesktopPreferencesSchema,
        UserRole,
        designTokenSchema,
        userRoleSchema,
    } from '@helios/contracts';
import
    {
        randomBytes,
        randomUUID,
        scryptSync,
        timingSafeEqual,
    } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';
import { env } from '../config/env';

type PersistedUser = {
	id: string;
	username: string;
	displayName: string;
	role: Exclude<UserRole, 'guest'>;
	passwordHash: string;
	createdAt: string;
};

type PersistedSession = {
	id: string;
	userId: string;
	createdAt: string;
	lastSeenAt: string;
	expiresAt: string;
};

type PersistedAudit = {
	id: string;
	createdAt: string;
	requestId: string;
	action: string;
	status: 'success' | 'failure' | 'denied';
	actorUserId: string | null;
	metadata: Record<string, unknown>;
};

type PersistedAppCenterState = {
	id: string;
	userId: string;
	disabledAppIds: string[];
	updatedAt: string;
};

type PersistedUserPreferences = {
	id: string;
	userId: string;
	preferences: UserDesktopPreferences;
};

type PlatformState = {
	users: PersistedUser[];
	sessions: PersistedSession[];
	theme: {
		tokens: DesignTokens;
		updatedAt: string;
		updatedBy: string | null;
	};
	appCenterStates: PersistedAppCenterState[];
	userPreferences: PersistedUserPreferences[];
	auditLogs: PersistedAudit[];
};

const persistedUserSchema = z.object({
	id: z.string(),
	username: z.string(),
	displayName: z.string(),
	role: userRoleSchema.refine((role) => role !== 'guest'),
	passwordHash: z.string(),
	createdAt: z.string(),
});

const persistedSessionSchema = z.object({
	id: z.string(),
	userId: z.string(),
	createdAt: z.string(),
	lastSeenAt: z.string(),
	expiresAt: z.string(),
});

const persistedAuditSchema = z.object({
	id: z.string(),
	createdAt: z.string(),
	requestId: z.string(),
	action: z.string(),
	status: z.enum(['success', 'failure', 'denied']),
	actorUserId: z.string().nullable(),
	metadata: z.record(z.string(), z.unknown()),
});

const persistedAppCenterStateSchema = z.object({
	id: z.string(),
	userId: z.string(),
	disabledAppIds: z.array(z.string()),
	updatedAt: z.string(),
});

const persistedUserPreferencesSchema = z.object({
	id: z.string(),
	userId: z.string(),
	preferences: userDesktopPreferencesSchema,
});

const platformStateSchema = z.object({
	users: z.array(persistedUserSchema),
	sessions: z.array(persistedSessionSchema),
	theme: z.object({
		tokens: designTokenSchema,
		updatedAt: z.string(),
		updatedBy: z.string().nullable(),
	}),
	appCenterStates: z.array(persistedAppCenterStateSchema).default([]),
	userPreferences: z.array(persistedUserPreferencesSchema).default([]),
	auditLogs: z.array(persistedAuditSchema),
});

const defaultThemeTokens: DesignTokens = {
	schemaVersion: '1.0.0',
	themeId: 'onyx-light',
	colors: {
		surface: {
			base: '#f7f8fa',
			muted: '#eceff3',
			subtle: '#dde3ea',
			contrast: '#121417',
		},
		text: {
			base: '#121417',
			muted: '#2e3743',
			subtle: '#5f6b7a',
			contrast: '#ffffff',
		},
		accent: {
			base: '#ffffff',
			muted: '#f2f2f2',
			subtle: '#e4e4e4',
			contrast: '#111111',
		},
		danger: {
			base: '#c0392b',
			muted: '#d35445',
			subtle: '#eb8f84',
			contrast: '#ffffff',
		},
		success: {
			base: '#2e7d32',
			muted: '#3d9741',
			subtle: '#88cb8b',
			contrast: '#ffffff',
		},
	},
	typography: {
		fontFamilySans: "'IBM Plex Sans', 'Segoe UI', sans-serif",
		fontFamilyMono: "'IBM Plex Mono', 'Consolas', monospace",
		scaleBase: 16,
	},
	spacing: {
		unit: 8,
		radiusSm: '4px',
		radiusMd: '8px',
		radiusLg: '14px',
	},
	motion: {
		durationFast: '120ms',
		durationNormal: '220ms',
		durationSlow: '360ms',
		easingStandard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
	},
	appExtensions: {},
};

function hashPassword(password: string): string {
	const salt = randomBytes(16).toString('hex');
	const hash = scryptSync(password, salt, 64).toString('hex');
	return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
	const [algorithm, salt, hash] = storedHash.split('$');
	if (algorithm !== 'scrypt' || !salt || !hash) {
		return false;
	}

	const candidateHash = scryptSync(password, salt, 64).toString('hex');
	return timingSafeEqual(
		Buffer.from(hash, 'hex'),
		Buffer.from(candidateHash, 'hex'),
	);
}

function buildSeedState(): PlatformState {
	const now = new Date().toISOString();
	const seedUsers: Array<
		Omit<PersistedUser, 'id' | 'passwordHash' | 'createdAt'>
	> = [
		{ username: 'owner', displayName: 'Owner', role: 'owner' },
		{ username: 'admin', displayName: 'Admin', role: 'admin' },
		{ username: 'member', displayName: 'Member', role: 'member' },
		{ username: 'viewer', displayName: 'Viewer', role: 'viewer' },
	];

	const users = seedUsers.map((user) => ({
		id: randomUUID(),
		username: user.username,
		displayName: user.displayName,
		role: user.role,
		passwordHash: hashPassword(`${user.username}123!`),
		createdAt: now,
	}));

	return {
		users,
		sessions: [],
		theme: {
			tokens: defaultThemeTokens,
			updatedAt: now,
			updatedBy: null,
		},
		appCenterStates: [],
		userPreferences: [],
		auditLogs: [],
	};
}

export class PlatformStore {
	private state: PlatformState;
	private readonly stateFilePath: string;
	private persistQueue: Promise<void> = Promise.resolve();

	private constructor(stateFilePath: string, state: PlatformState) {
		this.stateFilePath = stateFilePath;
		this.state = state;
	}

	static async initialize(stateFilePath: string): Promise<PlatformStore> {
		const resolvedPath = resolve(stateFilePath);
		await mkdir(dirname(resolvedPath), { recursive: true });

		try {
			const current = await readFile(resolvedPath, 'utf8');
			const parsed = platformStateSchema.parse(JSON.parse(current));
			return new PlatformStore(resolvedPath, parsed);
		} catch {
			const seeded = buildSeedState();
			const store = new PlatformStore(resolvedPath, seeded);
			await store.persist();
			return store;
		}
	}

	findUserByUsername(username: string): PersistedUser | undefined {
		return this.state.users.find(
			(user) => user.username.toLowerCase() === username.toLowerCase(),
		);
	}

	findUserById(userId: string): PersistedUser | undefined {
		return this.state.users.find((user) => user.id === userId);
	}

	verifyUserPassword(user: PersistedUser, password: string): boolean {
		return verifyPassword(password, user.passwordHash);
	}

	async updateUserProfile(input: {
		userId: string;
		displayName?: string;
		username?: string;
	}): Promise<{ id: string; username: string; displayName: string; role: Exclude<UserRole, 'guest'> }> {
		const user = this.findUserById(input.userId);
		if (!user) {
			throw new Error('User not found');
		}

		if (input.username && input.username.toLowerCase() !== user.username.toLowerCase()) {
			const existing = this.findUserByUsername(input.username);
			if (existing && existing.id !== user.id) {
				throw new Error('Username is already in use');
			}
			user.username = input.username;
		}

		if (typeof input.displayName === 'string') {
			user.displayName = input.displayName;
		}

		await this.persist();

		return {
			id: user.id,
			username: user.username,
			displayName: user.displayName,
			role: user.role,
		};
	}

	async updateUserPassword(input: {
		userId: string;
		newPassword: string;
	}): Promise<void> {
		const user = this.findUserById(input.userId);
		if (!user) {
			throw new Error('User not found');
		}

		user.passwordHash = hashPassword(input.newPassword);
		await this.persist();
	}

	async createSession(userId: string): Promise<PersistedSession> {
		const now = new Date();
		const expiresAt = new Date(
			now.getTime() + env.SESSION_TTL_MINUTES * 60 * 1000,
		).toISOString();

		const session: PersistedSession = {
			id: randomUUID(),
			userId,
			createdAt: now.toISOString(),
			lastSeenAt: now.toISOString(),
			expiresAt,
		};

		this.state.sessions = this.state.sessions.filter(
			(currentSession) => currentSession.userId !== userId,
		);
		this.state.sessions.push(session);
		await this.persist();
		return session;
	}

	async deleteSession(sessionId: string): Promise<void> {
		this.state.sessions = this.state.sessions.filter(
			(session) => session.id !== sessionId,
		);
		await this.persist();
	}

	async getSession(sessionId: string): Promise<PersistedSession | undefined> {
		const session = this.state.sessions.find(
			(current) => current.id === sessionId,
		);
		if (!session) {
			return undefined;
		}

		if (new Date(session.expiresAt).getTime() <= Date.now()) {
			this.state.sessions = this.state.sessions.filter(
				(current) => current.id !== sessionId,
			);
			await this.persist();
			return undefined;
		}

		session.lastSeenAt = new Date().toISOString();
		await this.persist();
		return session;
	}

	getActiveTheme(): PlatformState['theme'] {
		return this.state.theme;
	}

	async setActiveTheme(userId: string, tokens: DesignTokens): Promise<void> {
		this.state.theme = {
			tokens: designTokenSchema.parse(tokens),
			updatedAt: new Date().toISOString(),
			updatedBy: userId,
		};
		await this.persist();
	}

	async appendAudit(
		event: Omit<PersistedAudit, 'id' | 'createdAt'>,
	): Promise<void> {
		const audit: PersistedAudit = {
			id: randomUUID(),
			createdAt: new Date().toISOString(),
			...event,
		};

		this.state.auditLogs.push(audit);
		if (this.state.auditLogs.length > 2000) {
			this.state.auditLogs = this.state.auditLogs.slice(-2000);
		}
		await this.persist();
	}

	async listInstalledAppIdsForUser(
		userId: string,
		availableAppIds: string[],
	): Promise<string[]> {
		const appCenterState = this.state.appCenterStates.find(
			(entry) => entry.userId === userId,
		);
		const disabledSet = new Set(appCenterState?.disabledAppIds ?? []);

		return [...new Set(availableAppIds)].filter(
			(appId) => !disabledSet.has(appId),
		);
	}

	async setAppInstalledForUser(input: {
		userId: string;
		appId: string;
		installed: boolean;
	}): Promise<void> {
		const current = this.state.appCenterStates.find(
			(entry) => entry.userId === input.userId,
		);

		const disabledSet = new Set(current?.disabledAppIds ?? []);
		if (input.installed) {
			disabledSet.delete(input.appId);
		} else {
			disabledSet.add(input.appId);
		}

		const nextDisabled = [...disabledSet].sort((left, right) =>
			left.localeCompare(right),
		);

		if (current) {
			if (nextDisabled.length === 0) {
				this.state.appCenterStates = this.state.appCenterStates.filter(
					(entry) => entry.userId !== input.userId,
				);
				await this.persist();
				return;
			}

			const changed =
				nextDisabled.length !== current.disabledAppIds.length ||
				nextDisabled.some((appId, index) => appId !== current.disabledAppIds[index]);

			if (!changed) {
				return;
			}

			current.disabledAppIds = nextDisabled;
			current.updatedAt = new Date().toISOString();
			await this.persist();
			return;
		}

		if (nextDisabled.length === 0) {
			return;
		}

		this.state.appCenterStates.push({
			id: randomUUID(),
			userId: input.userId,
			disabledAppIds: nextDisabled,
			updatedAt: new Date().toISOString(),
		});
		await this.persist();
	}

	getUserPreferences(userId: string): UserDesktopPreferences | undefined {
		const entry = this.state.userPreferences.find(
			(current) => current.userId === userId,
		);
		if (!entry) {
			return undefined;
		}

		return entry.preferences;
	}

	async setUserPreferences(input: {
		userId: string;
		preferences: UserDesktopPreferences;
	}): Promise<void> {
		const parsedPreferences = userDesktopPreferencesSchema.parse(input.preferences);
		const existing = this.state.userPreferences.find(
			(current) => current.userId === input.userId,
		);

		if (existing) {
			existing.preferences = parsedPreferences;
			await this.persist();
			return;
		}

		this.state.userPreferences.push({
			id: randomUUID(),
			userId: input.userId,
			preferences: parsedPreferences,
		});
		await this.persist();
	}

	private async persist(): Promise<void> {
		this.persistQueue = this.persistQueue.then(async () => {
			await writeFile(
				this.stateFilePath,
				JSON.stringify(this.state, null, 2),
				'utf8',
			);
		});

		await this.persistQueue;
	}
}

let storePromise: Promise<PlatformStore> | undefined;

export function getPlatformStore(): Promise<PlatformStore> {
	if (!storePromise) {
		storePromise = PlatformStore.initialize(env.PLATFORM_STATE_FILE);
	}

	return storePromise;
}

export function resetPlatformStoreForTests(): void {
	storePromise = undefined;
}
