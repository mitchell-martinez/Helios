import { env } from './config/env';
import { createServerApp } from './app';

async function bootstrap(): Promise<void> {
	const app = await createServerApp();

	await app.listen({
		port: env.PORT,
		host: '0.0.0.0',
	});
}

bootstrap().catch((error) => {
	console.error(error);
	process.exit(1);
});
