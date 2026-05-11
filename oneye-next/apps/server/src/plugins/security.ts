import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import csrfProtection from '@fastify/csrf-protection';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { FastifyInstance } from 'fastify';
import { env } from '../config/env';

export async function registerSecurityPlugins(
	app: FastifyInstance,
): Promise<void> {
	await app.register(helmet, {
		contentSecurityPolicy: {
			directives: {
				defaultSrc: ["'self'"],
				connectSrc: ["'self'", env.CORS_ORIGIN],
				styleSrc: ["'self'", "'unsafe-inline'"],
				imgSrc: ["'self'", 'data:'],
			},
		},
	});

	await app.register(cors, {
		origin: env.CORS_ORIGIN,
		credentials: true,
	});

	await app.register(cookie, {
		secret: env.SESSION_SECRET,
		hook: 'onRequest',
	});

	await app.register(csrfProtection, {
		cookieOpts: {
			sameSite: 'strict',
			secure: env.NODE_ENV === 'production',
			httpOnly: true,
			path: '/',
		},
	});

	await app.register(rateLimit, {
		max: env.RATE_LIMIT_MAX,
		timeWindow: '1 minute',
	});
}
