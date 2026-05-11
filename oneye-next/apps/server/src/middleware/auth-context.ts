import { AppCapability, UserRole, capabilitiesForRole } from '@oneye/contracts';
import { FastifyRequest } from 'fastify';
import { env } from '../config/env';
import { resolveSessionIdentity } from '../services/auth-service';

export type OneyeRequestContext = {
	authenticated: boolean;
	userId: string | null;
	username: string | null;
	displayName: string | null;
	sessionId: string | null;
	role: UserRole;
	grantedCapabilities: Set<AppCapability>;
};

function createGuestContext(): OneyeRequestContext {
	return {
		authenticated: false,
		userId: null,
		username: null,
		displayName: null,
		sessionId: null,
		role: 'guest',
		grantedCapabilities: new Set(capabilitiesForRole('guest')),
	};
}

function getCookieValue(
	cookieHeader: string | undefined,
	name: string,
): string | null {
	if (!cookieHeader) {
		return null;
	}

	const cookies = cookieHeader.split(';').map((entry) => entry.trim());
	for (const cookie of cookies) {
		const [cookieName, ...rest] = cookie.split('=');
		if (cookieName !== name) {
			continue;
		}

		return rest.join('=') || null;
	}

	return null;
}

export async function resolveRequestContext(
	request: FastifyRequest,
): Promise<void> {
	const cookieHeader = Array.isArray(request.headers.cookie)
		? request.headers.cookie[0]
		: request.headers.cookie;
	const sessionId = getCookieValue(cookieHeader, env.SESSION_COOKIE_NAME);

	if (!sessionId) {
		request.oneyeContext = createGuestContext();
		return;
	}

	const identity = await resolveSessionIdentity(sessionId);
	if (!identity) {
		request.oneyeContext = createGuestContext();
		return;
	}

	request.oneyeContext = {
		authenticated: true,
		userId: identity.userId,
		username: identity.username,
		displayName: identity.displayName,
		sessionId,
		role: identity.role,
		grantedCapabilities: new Set(identity.grantedCapabilities),
	};
}
