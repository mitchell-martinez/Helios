import { OneyeRequestContext } from '../middleware/auth-context';

declare module 'fastify' {
	interface FastifyRequest {
		oneyeContext: OneyeRequestContext;
		csrfToken?: () => string;
	}
}

export {};
