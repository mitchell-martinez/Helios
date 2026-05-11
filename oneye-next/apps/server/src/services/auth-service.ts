import { AppCapability, UserRole, capabilitiesForRole } from '@oneye/contracts';
import { getPlatformStore } from './platform-store';

export type AuthIdentity = {
	userId: string;
	username: string;
	displayName: string;
	role: Exclude<UserRole, 'guest'>;
	grantedCapabilities: AppCapability[];
};

function toIdentity(user: {
	id: string;
	username: string;
	displayName: string;
	role: Exclude<UserRole, 'guest'>;
}): AuthIdentity {
	return {
		userId: user.id,
		username: user.username,
		displayName: user.displayName,
		role: user.role,
		grantedCapabilities: capabilitiesForRole(user.role),
	};
}

export async function loginWithPassword(input: {
	username: string;
	password: string;
	requestId: string;
}): Promise<{ identity: AuthIdentity; sessionId: string } | null> {
	const store = await getPlatformStore();
	const user = store.findUserByUsername(input.username);
	if (!user || !store.verifyUserPassword(user, input.password)) {
		await store.appendAudit({
			action: 'auth.login',
			status: 'failure',
			actorUserId: user?.id ?? null,
			requestId: input.requestId,
			metadata: { username: input.username },
		});
		return null;
	}

	const session = await store.createSession(user.id);
	await store.appendAudit({
		action: 'auth.login',
		status: 'success',
		actorUserId: user.id,
		requestId: input.requestId,
		metadata: { username: user.username },
	});

	return {
		identity: toIdentity(user),
		sessionId: session.id,
	};
}

export async function resolveSessionIdentity(
	sessionId: string,
): Promise<AuthIdentity | null> {
	const store = await getPlatformStore();
	const session = await store.getSession(sessionId);
	if (!session) {
		return null;
	}

	const user = store.findUserById(session.userId);
	if (!user) {
		await store.deleteSession(session.id);
		return null;
	}

	return toIdentity(user);
}

export async function logoutSession(input: {
	sessionId: string;
	requestId: string;
	actorUserId: string | null;
}): Promise<void> {
	const store = await getPlatformStore();
	await store.deleteSession(input.sessionId);
	await store.appendAudit({
		action: 'auth.logout',
		status: 'success',
		actorUserId: input.actorUserId,
		requestId: input.requestId,
		metadata: {},
	});
}
