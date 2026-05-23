import { randomUUID } from 'node:crypto';
import { posix } from 'node:path';
import { env } from '../config/env';
import { getPlatformStore } from './platform-store';
import { executePtyCommand } from './terminal-pty-adapter';
import {
	copyPath,
	createFolder,
	deletePath,
	listDirectory,
	movePath,
	readTextContent,
	touchPath,
	writeTextContent,
} from './vfs-service';

type TerminalOutputKind = 'prompt' | 'output' | 'error' | 'system' | 'clear';

export type TerminalOutputEvent = {
	cursor: number;
	kind: TerminalOutputKind;
	text: string;
	timestamp: string;
};

export type TerminalOutputStreamPayload = {
	events: TerminalOutputEvent[];
	nextCursor: number;
	staleCursor: boolean;
	closed: boolean;
};

export type TerminalSessionSnapshot = {
	id: string;
	userId: string;
	username: string;
	cwd: string;
	createdAt: string;
	closed: boolean;
};

type TerminalSession = TerminalSessionSnapshot & {
	history: string[];
	outputs: TerminalOutputEvent[];
	cursor: number;
	lastActivityAtMs: number;
	closedAtMs: number | null;
	variables: Record<string, string>;
};

type BuiltinResult = {
	stdout: string;
	stderr: string;
	exitCode: number;
	clear?: boolean;
	close?: boolean;
};

type ScriptExecutionResult = {
	outputs: string[];
	errors: string[];
	clear: boolean;
	closed: boolean;
	exitCode: number;
	executedCommands: string[];
};

type ChainSegment = {
	condition: 'always' | 'on-success';
	command: string;
};

export class TerminalServiceError extends Error {
	readonly statusCode: number;

	constructor(statusCode: number, message: string) {
		super(message);
		this.statusCode = statusCode;
	}
}

const sessions = new Map<string, TerminalSession>();
const sessionSubscribers = new Map<
	string,
	Map<
		string,
		{
			userId: string;
			cursor: number;
			onPayload: (payload: TerminalOutputStreamPayload) => void;
		}
	>
>();
const BUILTIN_COMMANDS = new Set([
	'help',
	'pwd',
	'ls',
	'cd',
	'cat',
	'mkdir',
	'touch',
	'cp',
	'mv',
	'rm',
	'write',
	'head',
	'tail',
	'wc',
	'grep',
	'echo',
	'date',
	'whoami',
	'history',
	'env',
	'printenv',
	'export',
	'unset',
	'which',
	'true',
	'false',
	'clear',
	'exit',
]);

function nowIso(): string {
	return new Date().toISOString();
}

function toSnapshot(session: TerminalSession): TerminalSessionSnapshot {
	return {
		id: session.id,
		userId: session.userId,
		username: session.username,
		cwd: session.cwd,
		createdAt: session.createdAt,
		closed: session.closed,
	};
}

function truncateEventText(value: string): string {
	if (value.length <= env.TERMINAL_MAX_EVENT_CHARS) {
		return value;
	}

	const remainder = value.length - env.TERMINAL_MAX_EVENT_CHARS;
	return `${value.slice(0, env.TERMINAL_MAX_EVENT_CHARS)}\n... truncated ${remainder} characters`;
}

function appendOutput(
	session: TerminalSession,
	kind: TerminalOutputKind,
	text: string,
): TerminalOutputEvent {
	const event: TerminalOutputEvent = {
		cursor: session.cursor + 1,
		kind,
		text: truncateEventText(text),
		timestamp: nowIso(),
	};

	session.cursor = event.cursor;
	session.outputs.push(event);

	if (session.outputs.length > env.TERMINAL_OUTPUT_HISTORY_LIMIT) {
		session.outputs = session.outputs.slice(-env.TERMINAL_OUTPUT_HISTORY_LIMIT);
	}

	const subscribers = sessionSubscribers.get(session.id);
	if (subscribers) {
		for (const subscriber of subscribers.values()) {
			if (subscriber.userId !== session.userId) {
				continue;
			}

			if (event.cursor <= subscriber.cursor) {
				continue;
			}

			subscriber.cursor = event.cursor;
			subscriber.onPayload({
				events: [event],
				nextCursor: event.cursor,
				staleCursor: false,
				closed: session.closed,
			});
		}
	}

	return event;
}

function parseShellWords(input: string): string[] {
	const tokens: string[] = [];
	const pattern = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|(\S+)/g;
	let match: RegExpExecArray | null;

	while ((match = pattern.exec(input)) !== null) {
		const token = match[1] ?? match[2] ?? match[3] ?? '';
		if (token.includes('\u0000')) {
			throw new TerminalServiceError(400, 'Command contains invalid null byte');
		}

		tokens.push(token.replace(/\\(["'\\])/g, '$1'));
	}

	return tokens;
}

function splitTopLevel(input: string, delimiter: string): string[] {
	const segments: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let escaped = false;

	for (let index = 0; index < input.length; index += 1) {
		const character = input[index] ?? '';

		if (escaped) {
			current += character;
			escaped = false;
			continue;
		}

		if (character === '\\' && quote !== "'") {
			current += character;
			escaped = true;
			continue;
		}

		if (quote) {
			current += character;
			if (character === quote) {
				quote = null;
			}
			continue;
		}

		if (character === '"' || character === "'") {
			quote = character;
			current += character;
			continue;
		}

		if (character === delimiter) {
			segments.push(current);
			current = '';
			continue;
		}

		current += character;
	}

	segments.push(current);
	return segments.map((segment) => segment.trim()).filter(Boolean);
}

function parseChainSegments(command: string): ChainSegment[] {
	const segments: ChainSegment[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let escaped = false;
	let nextCondition: ChainSegment['condition'] = 'always';

	for (let index = 0; index < command.length; index += 1) {
		const character = command[index] ?? '';

		if (escaped) {
			current += character;
			escaped = false;
			continue;
		}

		if (character === '\\' && quote !== "'") {
			current += character;
			escaped = true;
			continue;
		}

		if (quote) {
			current += character;
			if (character === quote) {
				quote = null;
			}
			continue;
		}

		if (character === '"' || character === "'") {
			quote = character;
			current += character;
			continue;
		}

		if (character === ';') {
			const trimmed = current.trim();
			if (trimmed.length > 0) {
				segments.push({ condition: nextCondition, command: trimmed });
			}
			current = '';
			nextCondition = 'always';
			continue;
		}

		if (character === '&' && command[index + 1] === '&') {
			const trimmed = current.trim();
			if (trimmed.length > 0) {
				segments.push({ condition: nextCondition, command: trimmed });
			}
			current = '';
			nextCondition = 'on-success';
			index += 1;
			continue;
		}

		current += character;
	}

	const finalSegment = current.trim();
	if (finalSegment.length > 0) {
		segments.push({ condition: nextCondition, command: finalSegment });
	}

	return segments;
}

function resolveShellPath(currentPath: string, providedPath?: string): string {
	if (!providedPath || providedPath.trim().length === 0) {
		return currentPath;
	}

	if (providedPath === '~') {
		return '/';
	}

	return posix.resolve(currentPath, providedPath);
}

function defaultVariables(username: string): Record<string, string> {
	return {
		USER: username,
		HOME: '/',
		PWD: '/',
	};
}

function applyBuiltInVariables(session: TerminalSession): Record<string, string> {
	return {
		...session.variables,
		USER: session.username,
		HOME: '/',
		PWD: session.cwd,
	};
}

function setVariable(
	session: TerminalSession,
	name: string,
	value: string,
): BuiltinResult | undefined {
	if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
		return {
			stdout: '',
			stderr: `export: invalid variable name: ${name}`,
			exitCode: 1,
		};
	}

	session.variables[name] = value;
	return undefined;
}

function expandVariables(input: string, session: TerminalSession): string {
	const variables = applyBuiltInVariables(session);
	return input
		.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_match, name: string) => {
			return variables[name] ?? '';
		})
		.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (_match, name: string) => {
			return variables[name] ?? '';
		});
}

function renderDirectoryEntry(entry: {
	name: string;
	kind: 'file' | 'directory';
	modifiedAt: string;
	size: number;
}): string {
	const marker = entry.kind === 'directory' ? 'd' : '-';
	const name = entry.kind === 'directory' ? `${entry.name}/` : entry.name;
	return `${marker} ${entry.size.toString().padStart(8, ' ')} ${entry.modifiedAt} ${name}`;
}

function touchSession(session: TerminalSession): void {
	session.lastActivityAtMs = Date.now();
}

function closeSessionInternal(session: TerminalSession, reason: string): void {
	if (session.closed) {
		return;
	}

	session.closed = true;
	session.closedAtMs = Date.now();
	appendOutput(session, 'system', `Session closed (${reason}).`);
}

function pruneSessions(): void {
	const nowMs = Date.now();

	for (const [sessionId, session] of sessions.entries()) {
		if (
			!session.closed &&
			nowMs - session.lastActivityAtMs > env.TERMINAL_SESSION_IDLE_MS
		) {
			closeSessionInternal(session, 'idle-timeout');
		}

		if (
			session.closed &&
			session.closedAtMs !== null &&
			nowMs - session.closedAtMs > env.TERMINAL_SESSION_IDLE_MS
		) {
			sessions.delete(sessionId);
		}
	}
}

function countActiveSessionsForUser(userId: string): number {
	let count = 0;
	for (const session of sessions.values()) {
		if (session.userId === userId && !session.closed) {
			count += 1;
		}
	}

	return count;
}

function getOwnedSession(userId: string, sessionId: string): TerminalSession {
	pruneSessions();
	const session = sessions.get(sessionId);
	if (!session || session.userId !== userId) {
		throw new TerminalServiceError(404, 'Terminal session not found');
	}

	return session;
}

async function appendTerminalAudit(input: {
	action: string;
	status: 'success' | 'failure' | 'denied';
	actorUserId: string;
	requestId: string;
	metadata: Record<string, unknown>;
}): Promise<void> {
	const store = await getPlatformStore();
	await store.appendAudit({
		action: input.action,
		status: input.status,
		actorUserId: input.actorUserId,
		requestId: input.requestId,
		metadata: input.metadata,
	});
}

function countTextMetrics(content: string): {
	lines: number;
	words: number;
	chars: number;
} {
	const lines = content.length === 0 ? 0 : content.split(/\r?\n/).length;
	const words = content.trim().length === 0 ? 0 : content.trim().split(/\s+/).length;
	const chars = content.length;

	return {
		lines,
		words,
		chars,
	};
}

function parseHeadTailArgs(args: string[]): {
	count: number;
	targetPath?: string;
	error?: string;
} {
	if (args.length === 0) {
		return { count: 10 };
	}

	if (args[0] === '-n') {
		const parsedCount = Number(args[1] ?? '');
		if (!Number.isInteger(parsedCount) || parsedCount < 0) {
			return { count: 10, error: 'Invalid line count for -n' };
		}

		const targetPath = args[2];
		return {
			count: parsedCount,
			...(targetPath ? { targetPath } : {}),
		};
	}

	const targetPath = args[0];
	return {
		count: 10,
		...(targetPath ? { targetPath } : {}),
	};
}

async function executeBuiltin(input: {
	session: TerminalSession;
	tokens: string[];
	stdin: string;
}): Promise<BuiltinResult> {
	const { session } = input;
	const commandName = (input.tokens[0] ?? '').toLowerCase();
	const args = input.tokens.slice(1);

	switch (commandName) {
		case 'help':
			return {
				stdout:
					'Built-ins: help, pwd, ls [path], cd [path], cat [path], mkdir <path...>, touch <path...>, cp <source> <dest>, mv <source> <dest>, rm <path...>, write <path> <text>, head [-n N] [path], tail [-n N] [path], wc [-l|-w|-c] [path], grep <pattern> [path], echo <text>, history, env, export NAME=value, unset NAME, which <cmd>, date, whoami, clear, exit\nOperators: cmd1 | cmd2, cmd1 && cmd2, cmd1; cmd2',
				stderr: '',
				exitCode: 0,
			};
		case 'pwd':
			return { stdout: session.cwd, stderr: '', exitCode: 0 };
		case 'date':
			return { stdout: new Date().toString(), stderr: '', exitCode: 0 };
		case 'whoami':
			return { stdout: session.username, stderr: '', exitCode: 0 };
		case 'true':
			return { stdout: '', stderr: '', exitCode: 0 };
		case 'false':
			return { stdout: '', stderr: '', exitCode: 1 };
		case 'clear':
			return { stdout: '', stderr: '', exitCode: 0, clear: true };
		case 'history': {
			const output = session.history
				.map((entry, index) => `${session.history.length - index}  ${entry}`)
				.join('\n');
			return {
				stdout: output || 'No history yet.',
				stderr: '',
				exitCode: 0,
			};
		}
		case 'echo':
			return { stdout: args.join(' '), stderr: '', exitCode: 0 };
		case 'printenv':
		case 'env': {
			const variables = Object.entries(applyBuiltInVariables(session))
				.sort(([left], [right]) => left.localeCompare(right))
				.map(([name, value]) => `${name}=${value}`)
				.join('\n');

			return {
				stdout: variables,
				stderr: '',
				exitCode: 0,
			};
		}
		case 'export': {
			if (args.length === 0) {
				const variables = Object.entries(applyBuiltInVariables(session))
					.sort(([left], [right]) => left.localeCompare(right))
					.map(([name, value]) => `${name}=${value}`)
					.join('\n');
				return { stdout: variables, stderr: '', exitCode: 0 };
			}

			for (const assignment of args) {
				const separatorIndex = assignment.indexOf('=');
				if (separatorIndex <= 0) {
					return {
						stdout: '',
						stderr: `export: expected NAME=value but received ${assignment}`,
						exitCode: 1,
					};
				}

				const name = assignment.slice(0, separatorIndex);
				const value = assignment.slice(separatorIndex + 1);
				const maybeError = setVariable(session, name, value);
				if (maybeError) {
					return maybeError;
				}
			}

			return { stdout: '', stderr: '', exitCode: 0 };
		}
		case 'unset': {
			if (args.length === 0) {
				return {
					stdout: '',
					stderr: 'unset: expected at least one variable name',
					exitCode: 1,
				};
			}

			for (const variableName of args) {
				if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(variableName)) {
					delete session.variables[variableName];
				}
			}

			return { stdout: '', stderr: '', exitCode: 0 };
		}
		case 'which': {
			if (args.length !== 1) {
				return {
					stdout: '',
					stderr: 'Usage: which <command>',
					exitCode: 1,
				};
			}

			const name = (args[0] ?? '').toLowerCase();
			if (BUILTIN_COMMANDS.has(name)) {
				return {
					stdout: `builtin:${name}`,
					stderr: '',
					exitCode: 0,
				};
			}

			return {
				stdout: '',
				stderr: `${name} not found`,
				exitCode: 1,
			};
		}
		case 'exit': {
			return {
				stdout: 'Goodbye.',
				stderr: '',
				exitCode: 0,
				close: true,
			};
		}
		case 'cd': {
			if (args.length > 1) {
				return { stdout: '', stderr: 'Usage: cd [path]', exitCode: 1 };
			}

			const nextPath = resolveShellPath(
				session.cwd,
				args[0] ?? session.variables.HOME ?? '/',
			);
			await listDirectory({
				userId: session.userId,
				path: nextPath,
			});
			session.cwd = nextPath;
			session.variables.PWD = nextPath;
			return { stdout: session.cwd, stderr: '', exitCode: 0 };
		}
		case 'ls': {
			if (args.length > 2) {
				return { stdout: '', stderr: 'Usage: ls [path]', exitCode: 1 };
			}

			const includeHidden = args.includes('-a') || args.includes('-la');
			const explicitPath = args.find((arg) => !arg.startsWith('-'));

			const listingPath = resolveShellPath(session.cwd, explicitPath ?? '.');
			const listing = await listDirectory({
				userId: session.userId,
				path: listingPath,
			});

			const filteredEntries = includeHidden
				? listing.entries
				: listing.entries.filter((entry) => !entry.name.startsWith('.'));

			if (filteredEntries.length === 0) {
				return { stdout: '(empty directory)', stderr: '', exitCode: 0 };
			}

			return {
				stdout: filteredEntries.map((entry) => renderDirectoryEntry(entry)).join('\n'),
				stderr: '',
				exitCode: 0,
			};
		}
		case 'cat': {
			if (args.length === 0) {
				return { stdout: input.stdin, stderr: '', exitCode: 0 };
			}

			const fileContents = await Promise.all(
				args.map(async (target) => {
					const filePath = resolveShellPath(session.cwd, target);
					const file = await readTextContent({
						userId: session.userId,
						path: filePath,
					});
					return file.content;
				}),
			);

			return {
				stdout: fileContents.join('\n'),
				stderr: '',
				exitCode: 0,
			};
		}
		case 'mkdir': {
			const targetPaths = args.filter((arg) => !arg.startsWith('-'));
			if (targetPaths.length < 1) {
				return { stdout: '', stderr: 'Usage: mkdir <path...>', exitCode: 1 };
			}

			for (const target of targetPaths) {
				const folderPath = resolveShellPath(session.cwd, target);
				await createFolder({
					userId: session.userId,
					path: folderPath,
				});
			}

			return { stdout: 'Directory created.', stderr: '', exitCode: 0 };
		}
		case 'touch': {
			if (args.length < 1) {
				return { stdout: '', stderr: 'Usage: touch <path...>', exitCode: 1 };
			}

			for (const target of args) {
				const path = resolveShellPath(session.cwd, target);
				await touchPath({
					userId: session.userId,
					path,
				});
			}

			return { stdout: '', stderr: '', exitCode: 0 };
		}
		case 'write': {
			if (args.length < 2) {
				return {
					stdout: '',
					stderr: 'Usage: write <path> <text>',
					exitCode: 1,
				};
			}

			const filePath = resolveShellPath(session.cwd, args[0]);
			const text = args.slice(1).join(' ');
			await writeTextContent({
				userId: session.userId,
				path: filePath,
				content: text,
			});
			return {
				stdout: `Wrote ${text.length} bytes to ${filePath}`,
				stderr: '',
				exitCode: 0,
			};
		}
		case 'cp': {
			if (args.length !== 2) {
				return {
					stdout: '',
					stderr: 'Usage: cp <source> <destination>',
					exitCode: 1,
				};
			}

			const sourcePath = resolveShellPath(session.cwd, args[0]);
			const destinationPath = resolveShellPath(session.cwd, args[1]);
			await copyPath({
				userId: session.userId,
				sourcePath,
				destinationPath,
			});

			return {
				stdout: `${sourcePath} copied to ${destinationPath}`,
				stderr: '',
				exitCode: 0,
			};
		}
		case 'mv': {
			if (args.length !== 2) {
				return {
					stdout: '',
					stderr: 'Usage: mv <source> <destination>',
					exitCode: 1,
				};
			}

			const sourcePath = resolveShellPath(session.cwd, args[0]);
			const destinationPath = resolveShellPath(session.cwd, args[1]);
			await movePath({
				userId: session.userId,
				sourcePath,
				destinationPath,
			});

			return {
				stdout: `${sourcePath} moved to ${destinationPath}`,
				stderr: '',
				exitCode: 0,
			};
		}
		case 'head': {
			const parsedArgs = parseHeadTailArgs(args);
			if (parsedArgs.error) {
				return {
					stdout: '',
					stderr: parsedArgs.error,
					exitCode: 1,
				};
			}

			let source = input.stdin;
			if (parsedArgs.targetPath) {
				const filePath = resolveShellPath(session.cwd, parsedArgs.targetPath);
				const file = await readTextContent({
					userId: session.userId,
					path: filePath,
				});
				source = file.content;
			}

			const lines = source.split(/\r?\n/).slice(0, parsedArgs.count);
			return {
				stdout: lines.join('\n'),
				stderr: '',
				exitCode: 0,
			};
		}
		case 'tail': {
			const parsedArgs = parseHeadTailArgs(args);
			if (parsedArgs.error) {
				return {
					stdout: '',
					stderr: parsedArgs.error,
					exitCode: 1,
				};
			}

			let source = input.stdin;
			if (parsedArgs.targetPath) {
				const filePath = resolveShellPath(session.cwd, parsedArgs.targetPath);
				const file = await readTextContent({
					userId: session.userId,
					path: filePath,
				});
				source = file.content;
			}

			const lines = source.split(/\r?\n/);
			const startIndex = Math.max(0, lines.length - parsedArgs.count);
			return {
				stdout: lines.slice(startIndex).join('\n'),
				stderr: '',
				exitCode: 0,
			};
		}
		case 'wc': {
			const [option, maybePath] = args;
			const hasOption = option === '-l' || option === '-w' || option === '-c';

			let source = input.stdin;
			const targetPath = hasOption ? maybePath : option;
			if (targetPath) {
				const filePath = resolveShellPath(session.cwd, targetPath);
				const file = await readTextContent({
					userId: session.userId,
					path: filePath,
				});
				source = file.content;
			}

			const metrics = countTextMetrics(source);
			if (option === '-l') {
				return {
					stdout: `${metrics.lines}`,
					stderr: '',
					exitCode: 0,
				};
			}

			if (option === '-w') {
				return {
					stdout: `${metrics.words}`,
					stderr: '',
					exitCode: 0,
				};
			}

			if (option === '-c') {
				return {
					stdout: `${metrics.chars}`,
					stderr: '',
					exitCode: 0,
				};
			}

			return {
				stdout: `${metrics.lines} ${metrics.words} ${metrics.chars}`,
				stderr: '',
				exitCode: 0,
			};
		}
		case 'grep': {
			if (args.length < 1) {
				return {
					stdout: '',
					stderr: 'Usage: grep <pattern> [path]',
					exitCode: 1,
				};
			}

			const patternText = args[0] ?? '';
			let matcher: RegExp;
			try {
				matcher = new RegExp(patternText);
			} catch {
				return {
					stdout: '',
					stderr: `Invalid regex pattern: ${patternText}`,
					exitCode: 1,
				};
			}

			let source = input.stdin;
			if (args[1]) {
				const filePath = resolveShellPath(session.cwd, args[1]);
				const file = await readTextContent({
					userId: session.userId,
					path: filePath,
				});
				source = file.content;
			}

			const matched = source
				.split(/\r?\n/)
				.filter((line) => matcher.test(line))
				.join('\n');

			if (matched.length === 0) {
				return {
					stdout: '',
					stderr: '',
					exitCode: 1,
				};
			}

			return {
				stdout: matched,
				stderr: '',
				exitCode: 0,
			};
		}
		case 'rm': {
			const targetPaths = args.filter((arg) => !arg.startsWith('-'));
			if (targetPaths.length < 1) {
				return { stdout: '', stderr: 'Usage: rm <path...>', exitCode: 1 };
			}

			for (const target of targetPaths) {
				const targetPath = resolveShellPath(session.cwd, target);
				if (targetPath === '/') {
					return {
						stdout: '',
						stderr: 'Refusing to delete terminal root',
						exitCode: 1,
					};
				}

				await deletePath({
					userId: session.userId,
					path: targetPath,
				});
			}

			return { stdout: 'Deleted.', stderr: '', exitCode: 0 };
		}
		default:
			return {
				stdout: '',
				stderr: `Command not found: ${commandName || '(empty)'}`,
				exitCode: 127,
			};
	}
}

async function executePipeline(input: {
	session: TerminalSession;
	segment: string;
}): Promise<{
	stdout: string;
	stderr: string;
	exitCode: number;
	clear: boolean;
	closed: boolean;
	executedCommands: string[];
}> {
	const parts = splitTopLevel(input.segment, '|');
	if (parts.length === 0) {
		return {
			stdout: '',
			stderr: '',
			exitCode: 0,
			clear: false,
			closed: false,
			executedCommands: [],
		};
	}

	let stdin = '';
	let combinedError = '';
	let exitCode = 0;
	let clear = false;
	let closed = false;
	const executedCommands: string[] = [];

	for (const part of parts) {
		const tokens = parseShellWords(part).map((token) =>
			expandVariables(token, input.session),
		);
		if (tokens.length === 0) {
			continue;
		}

		executedCommands.push(tokens[0] ?? '(unknown)');
		const result = await executeBuiltin({
			session: input.session,
			tokens,
			stdin,
		});

		stdin = result.stdout;
		exitCode = result.exitCode;
		if (result.stderr.length > 0) {
			combinedError =
				combinedError.length > 0
					? `${combinedError}\n${result.stderr}`
					: result.stderr;
		}

		if (result.clear) {
			clear = true;
		}

		if (result.close) {
			closed = true;
		}

		if (exitCode !== 0) {
			break;
		}
	}

	return {
		stdout: stdin,
		stderr: combinedError,
		exitCode,
		clear,
		closed,
		executedCommands,
	};
}

async function executeScript(input: {
	session: TerminalSession;
	command: string;
}): Promise<ScriptExecutionResult> {
	const chainSegments = parseChainSegments(input.command);

	const outputs: string[] = [];
	const errors: string[] = [];
	const executedCommands: string[] = [];
	let clear = false;
	let closed = false;
	let lastExitCode = 0;

	for (const segment of chainSegments) {
		if (segment.condition === 'on-success' && lastExitCode !== 0) {
			continue;
		}

		const result = await executePipeline({
			session: input.session,
			segment: segment.command,
		});

		executedCommands.push(...result.executedCommands);
		if (result.clear) {
			clear = true;
		}

		if (result.stdout.length > 0) {
			outputs.push(result.stdout);
		}

		if (result.stderr.length > 0) {
			errors.push(result.stderr);
		}

		lastExitCode = result.exitCode;
		if (result.closed) {
			closed = true;
			break;
		}
	}

	return {
		outputs,
		errors,
		clear,
		closed,
		exitCode: lastExitCode,
		executedCommands,
	};
}

async function executeScriptWithConfiguredAdapter(input: {
	session: TerminalSession;
	command: string;
}): Promise<ScriptExecutionResult> {
	if (env.TERMINAL_EXECUTION_MODE !== 'pty') {
		return executeScript(input);
	}

	const normalizedCommand = input.command.trim();
	if (normalizedCommand === 'clear') {
		return {
			outputs: [],
			errors: [],
			clear: true,
			closed: false,
			exitCode: 0,
			executedCommands: ['clear'],
		};
	}

	if (normalizedCommand === 'exit') {
		return {
			outputs: ['Goodbye.'],
			errors: [],
			clear: false,
			closed: true,
			exitCode: 0,
			executedCommands: ['exit'],
		};
	}

	const result = await executePtyCommand({
		userId: input.session.userId,
		username: input.session.username,
		cwd: input.session.cwd,
		command: input.command,
		variables: applyBuiltInVariables(input.session),
	});

	input.session.cwd = result.nextCwd;
	input.session.variables.PWD = result.nextCwd;

	const parsedTokens = parseShellWords(input.command);
	const executedCommand = (parsedTokens[0] ?? 'bash').toLowerCase();

	return {
		outputs: result.stdout.length > 0 ? [result.stdout] : [],
		errors: result.stderr.length > 0 ? [result.stderr] : [],
		clear: false,
		closed: false,
		exitCode: result.exitCode,
		executedCommands: [`pty:${executedCommand}`],
	};
}

export async function createTerminalSession(input: {
	userId: string;
	username: string;
	requestId: string;
}): Promise<{
	session: TerminalSessionSnapshot;
	cursor: number;
	events: TerminalOutputEvent[];
}> {
	pruneSessions();

	if (countActiveSessionsForUser(input.userId) >= env.TERMINAL_SESSION_MAX_PER_USER) {
		throw new TerminalServiceError(
			429,
			`Terminal session limit reached (${env.TERMINAL_SESSION_MAX_PER_USER})`,
		);
	}

	const createdAt = nowIso();
	const session: TerminalSession = {
		id: randomUUID(),
		userId: input.userId,
		username: input.username,
		cwd: '/',
		createdAt,
		closed: false,
		history: [],
		outputs: [],
		cursor: 0,
		lastActivityAtMs: Date.now(),
		closedAtMs: null,
		variables: defaultVariables(input.username),
	};

	appendOutput(
		session,
		'system',
		`Helios secure shell started for ${input.username}.`,
	);
	appendOutput(
		session,
		'system',
		'Shell access is constrained to your Helios user root and approved commands.',
	);
	appendOutput(
		session,
		'system',
		env.TERMINAL_EXECUTION_MODE === 'pty'
			? 'Execution mode: PTY adapter (bash-compatible, requires hardened sandbox).'
			: 'Execution mode: Built-in secure shell adapter.',
	);

	if (env.TERMINAL_EXECUTION_MODE === 'pty' && !env.TERMINAL_PTY_ENABLED) {
		appendOutput(
			session,
			'system',
			'Warning: PTY mode is configured but disabled; enable only in hardened sandbox runtime.',
		);
	}
	appendOutput(
		session,
		'system',
		'Type "help" for commands. Supports pipes (|), and chaining (;, &&).',
	);

	sessions.set(session.id, session);

	await appendTerminalAudit({
		action: 'terminal.session.create',
		status: 'success',
		actorUserId: input.userId,
		requestId: input.requestId,
		metadata: {
			sessionId: session.id,
		},
	});

	return {
		session: toSnapshot(session),
		cursor: 0,
		events: session.outputs,
	};
}

export async function executeTerminalCommand(input: {
	userId: string;
	sessionId: string;
	command: string;
	requestId: string;
}): Promise<{ accepted: true; nextCursor: number; closed: boolean }> {
	const command = input.command.trim();
	if (!command) {
		throw new TerminalServiceError(400, 'Command cannot be empty');
	}

	if (command.length > env.TERMINAL_MAX_COMMAND_LENGTH) {
		throw new TerminalServiceError(
			400,
			`Command exceeds maximum length (${env.TERMINAL_MAX_COMMAND_LENGTH})`,
		);
	}

	const session = getOwnedSession(input.userId, input.sessionId);
	if (session.closed) {
		throw new TerminalServiceError(409, 'Session is already closed');
	}

	touchSession(session);
	session.history.push(command);
	if (session.history.length > 200) {
		session.history = session.history.slice(-200);
	}

	appendOutput(session, 'prompt', `${session.cwd} $ ${command}`);

	try {
		const result = await executeScriptWithConfiguredAdapter({
			session,
			command,
		});

		if (result.clear) {
			appendOutput(session, 'clear', '');
		}

		for (const output of result.outputs) {
			appendOutput(session, 'output', output);
		}

		for (const errorText of result.errors) {
			appendOutput(session, 'error', errorText);
		}

		if (result.closed) {
			closeSessionInternal(session, 'user-exit');
		}

		await appendTerminalAudit({
			action: 'terminal.command.execute',
			status: result.exitCode === 0 ? 'success' : 'failure',
			actorUserId: input.userId,
			requestId: input.requestId,
			metadata: {
				sessionId: session.id,
				command,
				exitCode: result.exitCode,
				executedCommands: result.executedCommands,
			},
		});

		return {
			accepted: true,
			nextCursor: session.cursor,
			closed: session.closed,
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Command failed';
		appendOutput(session, 'error', message);
		await appendTerminalAudit({
			action: 'terminal.command.execute',
			status: 'failure',
			actorUserId: input.userId,
			requestId: input.requestId,
			metadata: {
				sessionId: session.id,
				command,
				error: message,
			},
		});
		return {
			accepted: true,
			nextCursor: session.cursor,
			closed: session.closed,
		};
	}
}

export function readTerminalOutput(input: {
	userId: string;
	sessionId: string;
	cursor?: number;
	limit?: number;
}): {
	session: TerminalSessionSnapshot;
	events: TerminalOutputEvent[];
	nextCursor: number;
	staleCursor: boolean;
	closed: boolean;
} {
	const session = getOwnedSession(input.userId, input.sessionId);
	touchSession(session);

	const requestedCursor = Math.max(0, input.cursor ?? 0);
	const requestedLimit = Math.max(1, input.limit ?? env.TERMINAL_OUTPUT_BATCH_LIMIT);
	const limit = Math.min(requestedLimit, env.TERMINAL_OUTPUT_BATCH_LIMIT);

	const earliestCursor = session.outputs[0]?.cursor;
	const staleCursor =
		typeof earliestCursor === 'number' &&
		session.outputs.length > 0 &&
		requestedCursor < earliestCursor - 1;

	const effectiveCursor =
		staleCursor && typeof earliestCursor === 'number'
			? earliestCursor - 1
			: requestedCursor;

	const events = session.outputs
		.filter((event) => event.cursor > effectiveCursor)
		.slice(0, limit);

	const nextCursor = events.at(-1)?.cursor ?? effectiveCursor;

	return {
		session: toSnapshot(session),
		events,
		nextCursor,
		staleCursor,
		closed: session.closed,
	};
}

export function subscribeTerminalOutput(input: {
	userId: string;
	sessionId: string;
	cursor?: number;
	onPayload: (payload: TerminalOutputStreamPayload) => void;
}): () => void {
	const session = getOwnedSession(input.userId, input.sessionId);
	touchSession(session);

	const subscriberId = randomUUID();
	const cursor = Math.max(0, input.cursor ?? 0);
	const subscribersForSession =
		sessionSubscribers.get(input.sessionId) ??
		new Map<
			string,
			{
				userId: string;
				cursor: number;
				onPayload: (payload: TerminalOutputStreamPayload) => void;
			}
		>();

	subscribersForSession.set(subscriberId, {
		userId: input.userId,
		cursor,
		onPayload: input.onPayload,
	});
	sessionSubscribers.set(input.sessionId, subscribersForSession);

	const initial = readTerminalOutput({
		userId: input.userId,
		sessionId: input.sessionId,
		cursor,
		limit: env.TERMINAL_OUTPUT_BATCH_LIMIT,
	});

	const currentSubscriber = subscribersForSession.get(subscriberId);
	if (currentSubscriber) {
		currentSubscriber.cursor = initial.nextCursor;
	}

	input.onPayload({
		events: initial.events,
		nextCursor: initial.nextCursor,
		staleCursor: initial.staleCursor,
		closed: initial.closed,
	});

	return () => {
		const activeSubscribers = sessionSubscribers.get(input.sessionId);
		if (!activeSubscribers) {
			return;
		}

		activeSubscribers.delete(subscriberId);
		if (activeSubscribers.size === 0) {
			sessionSubscribers.delete(input.sessionId);
		}
	};
}

export async function closeTerminalSession(input: {
	userId: string;
	sessionId: string;
	requestId: string;
}): Promise<{ closed: boolean }> {
	const session = getOwnedSession(input.userId, input.sessionId);
	closeSessionInternal(session, 'api-close');
	sessions.delete(session.id);

	await appendTerminalAudit({
		action: 'terminal.session.close',
		status: 'success',
		actorUserId: input.userId,
		requestId: input.requestId,
		metadata: {
			sessionId: session.id,
		},
	});

	return { closed: true };
}

export function resetTerminalServiceForTests(): void {
	sessions.clear();
	sessionSubscribers.clear();
}
