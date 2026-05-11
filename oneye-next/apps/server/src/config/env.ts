import { z } from 'zod';

const envSchema = z.object({
	NODE_ENV: z
		.enum(['development', 'test', 'production'])
		.default('development'),
	PORT: z.coerce.number().int().positive().default(4000),
	CORS_ORIGIN: z.string().default('http://localhost:5173'),
	SESSION_COOKIE_NAME: z.string().default('oneye_session'),
	SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(480),
	PLATFORM_STATE_FILE: z.string().default('./data/platform-state.json'),
	USER_DATA_ROOT: z.string().default('./data/users'),
	SESSION_SECRET: z
		.string()
		.min(24)
		.default('change-me-for-production-only-local'),
	RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
});

export const env = envSchema.parse(process.env);
