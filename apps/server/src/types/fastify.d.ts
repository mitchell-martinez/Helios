import { heliosRequestContext } from '../middleware/auth-context';

declare module 'fastify' {
	interface FastifyRequest {
		heliosContext: heliosRequestContext;
		csrfToken?: () => string;
	}
}

export { };

