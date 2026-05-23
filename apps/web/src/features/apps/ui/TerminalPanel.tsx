import { useEffect, useRef, useState } from 'react';
import {
	API_BASE_URL,
	ApiError,
	apiDelete,
	apiGet,
	apiPost,
} from '../../../shared/api/client';

type TerminalLine = {
	id: string;
	text: string;
	kind: 'prompt' | 'output' | 'error' | 'system';
};

type TerminalEvent = {
	cursor: number;
	kind: 'prompt' | 'output' | 'error' | 'system' | 'clear';
	text: string;
	timestamp: string;
};

type CreateTerminalSessionResponse = {
	session: {
		id: string;
		userId: string;
		username: string;
		cwd: string;
		createdAt: string;
		closed: boolean;
	};
	cursor: number;
	events: TerminalEvent[];
};

type ExecuteTerminalCommandResponse = {
	accepted: true;
	nextCursor: number;
	closed: boolean;
};

type ReadTerminalOutputResponse = {
	events: TerminalEvent[];
	nextCursor: number;
	staleCursor: boolean;
	closed: boolean;
};

type CloseTerminalSessionResponse = {
	closed: boolean;
};

function parseApiError(error: unknown): string {
	if (error instanceof ApiError) {
		try {
			const payload = JSON.parse(error.message) as { error?: string };
			if (payload.error) {
				return payload.error;
			}
		} catch {
			// Leave parsing failures to fallback text.
		}

		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return 'Terminal request failed';
}

function eventToLine(event: TerminalEvent): TerminalLine | null {
	if (event.kind === 'clear') {
		return null;
	}

	return {
		id: `${event.cursor}`,
		text: event.text,
		kind: event.kind,
	};
}

export function TerminalPanel(): JSX.Element {
	const [lines, setLines] = useState<TerminalLine[]>([
		{
			id: '0',
			text: 'Starting secure shell session...',
			kind: 'system',
		},
	]);
	const [inputValue, setInputValue] = useState('');
	const [history, setHistory] = useState<string[]>([]);
	const [historyIndex, setHistoryIndex] = useState(-1);
	const [sessionId, setSessionId] = useState<string | null>(null);
	const [sessionClosed, setSessionClosed] = useState(false);
	const [bootError, setBootError] = useState<string | null>(null);
	const [outputTransport, setOutputTransport] = useState<'stream' | 'polling'>(
		'polling',
	);
	const terminalEndRef = useRef<HTMLDivElement>(null);
	const cursorRef = useRef(0);
	const pollInFlightRef = useRef(false);
	const sessionIdRef = useRef<string | null>(null);
	const streamRef = useRef<EventSource | null>(null);
	const sessionClosedRef = useRef(false);

	function closeStream(): void {
		if (streamRef.current) {
			streamRef.current.close();
			streamRef.current = null;
		}
	}

	function applyEvents(events: TerminalEvent[], resetOutput: boolean): void {
		setLines((previous) => {
			let next = resetOutput ? [] : [...previous];

			for (const event of events) {
				if (event.kind === 'clear') {
					next = [];
					continue;
				}

				const line = eventToLine(event);
				if (line) {
					next.push(line);
				}
			}

			return next;
		});
	}

	async function fetchOutput(activeSessionId: string): Promise<void> {
		if (pollInFlightRef.current) {
			return;
		}

		pollInFlightRef.current = true;
		try {
			const output = await apiGet<ReadTerminalOutputResponse>(
				`/api/terminal/sessions/${activeSessionId}/output?cursor=${cursorRef.current}`,
			);

			if (output.events.length > 0 || output.staleCursor) {
				applyEvents(output.events, output.staleCursor);
			}

			cursorRef.current = output.nextCursor;
			if (output.closed) {
				setSessionClosed(true);
			}
		} catch (error) {
			const message = parseApiError(error);
			setBootError(message);
			setSessionClosed(true);
			setLines((previous) => [
				...previous,
				{
					id: `${Date.now()}`,
					text: message,
					kind: 'error',
				},
			]);
		} finally {
			pollInFlightRef.current = false;
		}
	}

	function startOutputStream(activeSessionId: string): boolean {
		if (typeof EventSource === 'undefined') {
			return false;
		}

		try {
			const streamUrl = new URL(
				`/api/terminal/sessions/${activeSessionId}/stream`,
				API_BASE_URL,
			);
			streamUrl.searchParams.set('cursor', `${cursorRef.current}`);

			const source = new EventSource(streamUrl.toString(), {
				withCredentials: true,
			});
			streamRef.current = source;

			source.addEventListener('terminal.output', (event) => {
				try {
					const payload = JSON.parse((event as MessageEvent).data) as ReadTerminalOutputResponse;
					if (payload.events.length > 0 || payload.staleCursor) {
						applyEvents(payload.events, payload.staleCursor);
					}

					cursorRef.current = payload.nextCursor;
					if (payload.closed) {
						setSessionClosed(true);
						closeStream();
					}
				} catch {
					setBootError('Terminal stream payload parsing failed');
				}
			});

			source.onerror = () => {
				closeStream();
				if (!sessionClosedRef.current) {
					setOutputTransport('polling');
					void fetchOutput(activeSessionId);
				}
			};

			source.onopen = () => {
				setOutputTransport('stream');
				setBootError(null);
			};

			return true;
		} catch {
			closeStream();
			return false;
		}
	}

	useEffect(() => {
		sessionClosedRef.current = sessionClosed;
	}, [sessionClosed]);

	useEffect(() => {
		let isDisposed = false;

		async function openSession(): Promise<void> {
			setBootError(null);
			setOutputTransport('polling');
			closeStream();
			try {
				const created = await apiPost<
					CreateTerminalSessionResponse,
					Record<string, never>
				>('/api/terminal/sessions', {});

				if (isDisposed) {
					return;
				}

				sessionIdRef.current = created.session.id;
				setSessionId(created.session.id);
				cursorRef.current = created.cursor;
				setSessionClosed(created.session.closed);
				setLines([]);
				applyEvents(created.events, true);

				if (!created.session.closed) {
					const streamStarted = startOutputStream(created.session.id);
					if (!streamStarted) {
						setOutputTransport('polling');
					}
				}
			} catch (error) {
				if (isDisposed) {
					return;
				}

				const message = parseApiError(error);
				setBootError(message);
				setSessionClosed(true);
				setLines([
					{
						id: 'terminal-start-error',
						text: message,
						kind: 'error',
					},
				]);
			}
		}

		void openSession();

		return () => {
			isDisposed = true;
			closeStream();
			const currentSessionId = sessionIdRef.current;
			if (currentSessionId) {
				void apiDelete<CloseTerminalSessionResponse>(
					`/api/terminal/sessions/${currentSessionId}`,
				).catch(() => undefined);
			}
		};
	}, []);

	useEffect(() => {
		if (!sessionId || sessionClosed || outputTransport !== 'polling') {
			return;
		}

		void fetchOutput(sessionId);
		const intervalId = window.setInterval(() => {
			void fetchOutput(sessionId);
		}, 700);

		return () => {
			window.clearInterval(intervalId);
		};
	}, [sessionId, sessionClosed, outputTransport]);

	useEffect(() => {
		terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
	}, [lines]);

	async function executeCommand(command: string): Promise<void> {
		const trimmed = command.trim();
		if (!trimmed || !sessionId || sessionClosed) return;

		const newHistory = [trimmed, ...history].slice(0, 100);
		setHistory(newHistory);
		setHistoryIndex(-1);
		setInputValue('');

		try {
			const result = await apiPost<
				ExecuteTerminalCommandResponse,
				{ command: string }
			>(`/api/terminal/sessions/${sessionId}/execute`, {
				command: trimmed,
			});

			if (result.closed) {
				setSessionClosed(true);
				closeStream();
			}

			if (outputTransport === 'polling') {
				await fetchOutput(sessionId);
			}
		} catch (error) {
			setLines((previous) => [
				...previous,
				{
					id: `${Date.now()}`,
					text: parseApiError(error),
					kind: 'error',
				},
			]);
		}
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			void executeCommand(inputValue);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			const nextIndex = historyIndex + 1;
			if (nextIndex < history.length) {
				setHistoryIndex(nextIndex);
				setInputValue(history[nextIndex] ?? '');
			}
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (historyIndex > 0) {
				const nextIndex = historyIndex - 1;
				setHistoryIndex(nextIndex);
				setInputValue(history[nextIndex] ?? '');
			} else if (historyIndex === 0) {
				setHistoryIndex(-1);
				setInputValue('');
			}
		}
	}

	function lineColor(kind: TerminalLine['kind']): string {
		switch (kind) {
			case 'error':
				return '#ff9f9f';
			case 'system':
				return '#8ac6ff';
			case 'output':
				return '#9bb3a2';
			case 'prompt':
			default:
				return '#dff5e7';
		}
	}

	return (
		<div
			style={{
				padding: '1rem',
				height: '100%',
				display: 'grid',
				gridTemplateRows: '1fr auto',
				gap: '0.75rem',
				background: 'rgba(19, 24, 31, 0.72)',
				color: '#dff5e7',
				fontFamily: 'monospace',
				fontSize: '0.9rem',
			}}
		>
			<div
				style={{
					overflow: 'auto',
					background: 'rgba(8, 12, 16, 0.8)',
					border: '1px solid rgba(255, 255, 255, 0.12)',
					borderRadius: '10px',
					padding: '0.75rem',
					lineHeight: '1.5',
					minHeight: 0,
				}}
			>
				{bootError && (
					<div style={{ color: '#ff9f9f', marginBottom: '0.5rem' }}>
						{bootError}
					</div>
				)}
				{lines.map((line) => (
					<div key={line.id} style={{ color: lineColor(line.kind) }}>
						{line.text}
					</div>
				))}
				<div ref={terminalEndRef} />
			</div>

			<div style={{ display: 'flex', gap: '0.5rem' }}>
				<span style={{ color: '#dff5e7' }}>$</span>
				<input
					type='text'
					value={inputValue}
					onChange={(e) => setInputValue(e.target.value)}
					onKeyDown={handleKeyDown}
					autoFocus
					disabled={!sessionId || sessionClosed}
					placeholder={
						sessionClosed
							? 'Session closed'
							: 'Type a command and press Enter'
					}
					style={{
						flex: 1,
						padding: '0.5rem',
						background: 'rgba(8, 12, 16, 0.8)',
						color: '#dff5e7',
						border: '1px solid rgba(255, 255, 255, 0.12)',
						borderRadius: '10px',
						fontFamily: 'monospace',
						fontSize: '0.9rem',
					}}
				/>
			</div>
		</div>
	);
}

