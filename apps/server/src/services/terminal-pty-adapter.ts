import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { relative, resolve, sep } from 'node:path';
import { env } from '../config/env';
import { ensureUserRoot, resolveAbsoluteUserPath } from './vfs-service';

export type PtyCommandExecutionInput = {
	userId: string;
	username: string;
	cwd: string;
	command: string;
	variables: Record<string, string>;
};

export type PtyCommandExecutionResult = {
	stdout: string;
	stderr: string;
	exitCode: number;
	nextCwd: string;
};

function normalizeShellPathFromAbsolute(userId: string, absolutePath: string): string {
	const userRoot = resolveAbsoluteUserPath(userId, '/');
	const normalizedAbsolute = resolve(absolutePath);

	if (normalizedAbsolute === userRoot) {
		return '/';
	}

	if (!normalizedAbsolute.startsWith(`${userRoot}${sep}`)) {
		throw new Error('PTY session attempted to leave user root boundary');
	}

	const relativePath = relative(userRoot, normalizedAbsolute).replace(/\\/g, '/');
	return `/${relativePath}`;
}

function sanitizeEnvironment(input: {
	userRoot: string;
	username: string;
	variables: Record<string, string>;
}): Record<string, string> {
	const sanitized: Record<string, string> = {
		PATH: process.env.PATH ?? '/usr/bin:/bin',
		HOME: input.userRoot,
		PWD: input.userRoot,
		USER: input.username,
		SHELL: '/bin/bash',
		TERM: 'xterm-256color',
	};

	for (const [key, value] of Object.entries(input.variables)) {
		if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
			continue;
		}

		if (
			key.startsWith('BASH_') ||
			key === 'LD_PRELOAD' ||
			key === 'DYLD_INSERT_LIBRARIES'
		) {
			continue;
		}

		sanitized[key] = value;
	}

	return sanitized;
}

export async function executePtyCommand(
	input: PtyCommandExecutionInput,
): Promise<PtyCommandExecutionResult> {
	if (!env.TERMINAL_PTY_ENABLED) {
		throw new Error(
			'PTY mode is configured but disabled. Set TERMINAL_PTY_ENABLED=true only in a hardened sandbox runtime.',
		);
	}

	if (process.platform === 'win32') {
		throw new Error('PTY mode is currently unsupported on Windows hosts.');
	}

	await ensureUserRoot(input.userId);

	const userRoot = resolveAbsoluteUserPath(input.userId, '/');
	const commandCwd = resolveAbsoluteUserPath(input.userId, input.cwd);
	const shell = '/bin/bash';
	const marker = `__HELIOS_PWD__${randomUUID().replace(/-/g, '')}__`;

	const wrappedCommand = `${input.command}\n__helios_status=$?\nprintf "\\n${marker}%s\\n" "$PWD" >&2\nexit $__helios_status`;

	const executionEnvironment = sanitizeEnvironment({
		userRoot,
		username: input.username,
		variables: {
			...input.variables,
			PWD: commandCwd,
			HOME: userRoot,
			USER: input.username,
		},
	});

	return await new Promise<PtyCommandExecutionResult>((resolvePromise, rejectPromise) => {
		const child = spawn(shell, ['--noprofile', '--norc', '-lc', wrappedCommand], {
			cwd: commandCwd,
			env: executionEnvironment,
			stdio: ['ignore', 'pipe', 'pipe'],
		});

		let stdout = '';
		let stderr = '';
		let capturedBytes = 0;
		let timedOut = false;
		let outputLimitExceeded = false;

		const timeoutId = setTimeout(() => {
			timedOut = true;
			child.kill('SIGKILL');
		}, env.TERMINAL_PTY_COMMAND_TIMEOUT_MS);

		const appendChunk = (chunk: Buffer, target: 'stdout' | 'stderr'): void => {
			capturedBytes += chunk.byteLength;
			if (capturedBytes > env.TERMINAL_PTY_MAX_OUTPUT_BYTES) {
				outputLimitExceeded = true;
				child.kill('SIGKILL');
				return;
			}

			const text = chunk.toString('utf8');
			if (target === 'stdout') {
				stdout += text;
			} else {
				stderr += text;
			}
		};

		child.stdout.on('data', (chunk: Buffer) => appendChunk(chunk, 'stdout'));
		child.stderr.on('data', (chunk: Buffer) => appendChunk(chunk, 'stderr'));
		child.on('error', (error) => {
			clearTimeout(timeoutId);
			rejectPromise(error);
		});
		child.on('close', (code) => {
			clearTimeout(timeoutId);

			const stderrLines = stderr.split(/\r?\n/);
			let markerPath: string | null = null;
			const cleanedStderrLines: string[] = [];
			for (const line of stderrLines) {
				if (line.startsWith(marker)) {
					markerPath = line.slice(marker.length);
					continue;
				}

				cleanedStderrLines.push(line);
			}

			let nextCwd = input.cwd;
			if (markerPath && markerPath.trim().length > 0) {
				try {
					nextCwd = normalizeShellPathFromAbsolute(input.userId, markerPath.trim());
				} catch (error) {
					cleanedStderrLines.push(
						error instanceof Error
							? error.message
							: 'Unable to resolve next PTY working directory',
					);
				}
			}

			if (timedOut) {
				cleanedStderrLines.push(
					`PTY command exceeded timeout (${env.TERMINAL_PTY_COMMAND_TIMEOUT_MS} ms).`,
				);
			}

			if (outputLimitExceeded) {
				cleanedStderrLines.push(
					`PTY output exceeded limit (${env.TERMINAL_PTY_MAX_OUTPUT_BYTES} bytes).`,
				);
			}

			resolvePromise({
				stdout: stdout.trimEnd(),
				stderr: cleanedStderrLines.join('\n').trim(),
				exitCode: timedOut ? 124 : outputLimitExceeded ? 137 : code ?? 1,
				nextCwd,
			});
		});
	});
}
