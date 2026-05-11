export const securityBaseline = {
	passwordHashAlgorithm: 'argon2id',
	session: {
		idleTimeoutMinutes: 30,
		absoluteTimeoutHours: 12,
		cookie: {
			httpOnly: true,
			sameSite: 'strict',
			secure: true,
		},
	},
	csrf: {
		strategy: 'double-submit-cookie',
	},
	upload: {
		maxBytes: 25 * 1024 * 1024,
		blockedExtensions: ['.php', '.exe', '.sh', '.bat'],
		scanRequired: true,
	},
	audit: {
		logAuthEvents: true,
		logAdminActions: true,
		retainDays: 180,
	},
} as const;

export type SecurityBaseline = typeof securityBaseline;
