import { useRef, useState } from 'react';

type TerminalLine = {
	id: string;
	text: string;
	isCommand: boolean;
	isOutput: boolean;
};

const COMMANDS = {
	help: 'Try: help, clear, echo, history, whoami, date, uptime',
	clear: 'CLEAR',
	echo: 'Usage: echo [your text]',
	history: 'Recent commands',
	whoami: 'owner',
	date: new Date().toLocaleString(),
	uptime: 'Everything is running smoothly.',
} as const;

export function TerminalPanel(): JSX.Element {
	const [lines, setLines] = useState<TerminalLine[]>([
		{
			id: '0',
			text: '$ Welcome back. This is your command space.',
			isCommand: false,
			isOutput: false,
		},
		{
			id: '1',
			text: '$ Type "help" to see what you can do.',
			isCommand: false,
			isOutput: false,
		},
	]);
	const [inputValue, setInputValue] = useState('');
	const [history, setHistory] = useState<string[]>([]);
	const [historyIndex, setHistoryIndex] = useState(-1);
	const terminalEndRef = useRef<HTMLDivElement>(null);

	function executeCommand(command: string): void {
		const trimmed = command.trim();
		if (!trimmed) return;

		// Add command to display
		setLines((prev) => [
			...prev,
			{
				id: String(prev.length),
				text: `$ ${trimmed}`,
				isCommand: true,
				isOutput: false,
			},
		]);

		// Add to history
		const newHistory = [trimmed, ...history];
		setHistory(newHistory);
		setHistoryIndex(-1);

		// Process command
		const parts = trimmed.split(' ');
		const cmd: string = parts[0] ?? 'unknown';
		const args: string = parts.slice(1).join(' ');

		let output = '';

		switch (cmd) {
			case 'help':
				output = COMMANDS.help;
				break;
			case 'clear':
				setLines([]);
				setInputValue('');
				return;
			case 'echo':
				output = args || '(empty line)';
				break;
			case 'history':
				output = newHistory.slice(0, 10).join('\n');
				break;
			case 'whoami':
				output = COMMANDS.whoami;
				break;
			case 'date':
				output = COMMANDS.date;
				break;
			case 'uptime':
				output = COMMANDS.uptime;
				break;
			default:
				output = `Command not found: ${cmd}`;
		}

		setLines((prev) => [
			...prev,
			{
				id: String(prev.length),
				text: output,
				isCommand: false,
				isOutput: true,
			},
		]);

		setInputValue('');

		// Scroll to bottom
		setTimeout(() => {
			terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
		}, 0);
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			executeCommand(inputValue);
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
				{lines.map((line) => (
					<div key={line.id} style={{ color: line.isOutput ? '#9bb3a2' : '#dff5e7' }}>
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

