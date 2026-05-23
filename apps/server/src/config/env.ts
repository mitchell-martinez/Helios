import { z } from 'zod';

const booleanFlagSchema = z
	.union([z.boolean(), z.string(), z.number()])
	.transform((value) => {
		if (typeof value === 'boolean') {
			return value;
		}

		if (typeof value === 'number') {
			return value !== 0;
		}

		const normalized = value.trim().toLowerCase();
		return normalized === '1' || normalized === 'true' || normalized === 'yes';
	});

const envSchema = z.object({
	NODE_ENV: z
		.enum(['development', 'test', 'production'])
		.default('development'),
	PORT: z.coerce.number().int().positive().default(4000),
	CORS_ORIGIN: z.string().default('http://localhost:5173'),
	SESSION_COOKIE_NAME: z.string().default('helios_session'),
	SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(480),
	PLATFORM_STATE_FILE: z.string().default('./data/platform-state.json'),
	USER_DATA_ROOT: z.string().default('./data/users'),
	SESSION_SECRET: z
		.string()
		.min(24)
		.default('change-me-for-production-only-local'),
	RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
	TERMINAL_SESSION_MAX_PER_USER: z.coerce.number().int().positive().default(2),
	TERMINAL_SESSION_IDLE_MS: z.coerce.number().int().positive().default(600000),
	TERMINAL_MAX_COMMAND_LENGTH: z.coerce.number().int().positive().default(4000),
	TERMINAL_OUTPUT_HISTORY_LIMIT: z.coerce
		.number()
		.int()
		.positive()
		.default(1500),
	TERMINAL_OUTPUT_BATCH_LIMIT: z.coerce.number().int().positive().default(250),
	TERMINAL_MAX_EVENT_CHARS: z.coerce.number().int().positive().default(10000),
	TERMINAL_EXECUTION_MODE: z.enum(['builtin', 'pty']).default('builtin'),
	TERMINAL_PTY_ENABLED: booleanFlagSchema.default(false),
	TERMINAL_PTY_COMMAND_TIMEOUT_MS: z.coerce
		.number()
		.int()
		.positive()
		.default(15000),
	TERMINAL_PTY_MAX_OUTPUT_BYTES: z.coerce
		.number()
		.int()
		.positive()
		.default(128000),
});

export const env = envSchema.parse(process.env);
