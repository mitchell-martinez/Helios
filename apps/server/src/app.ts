import Fastify, { FastifyInstance, FastifyServerOptions } from 'fastify';
import { resolveRequestContext } from './middleware/auth-context';
import { attachRequestId } from './middleware/request-id';
import { registerSecurityPlugins } from './plugins/security';
import { registerAuthRoutes } from './routes/auth';
import { registerFileRoutes } from './routes/files';
import { registerSystemRoutes } from './routes/system';
import { registerTerminalRoutes } from './routes/terminal';
import { registerThemeRoutes } from './routes/theme';
import { registerUserPreferencesRoutes } from './routes/user-preferences';

export async function createServerApp(
	options: FastifyServerOptions = {},
): Promise<FastifyInstance> {
	const app = Fastify({
		logger: true,
		...options,
	});

	app.addHook('onRequest', attachRequestId);
	app.addHook('onRequest', resolveRequestContext);

	await registerSecurityPlugins(app);
	await registerAuthRoutes(app);
	await registerFileRoutes(app);
	await registerSystemRoutes(app);
	await registerTerminalRoutes(app);
	await registerThemeRoutes(app);
	await registerUserPreferencesRoutes(app);

	return app;
}
