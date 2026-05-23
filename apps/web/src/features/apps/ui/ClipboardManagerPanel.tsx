import { useMemo } from 'react';

type ClipboardEntry = {
	id: string;
	text: string;
	createdAt: number;
};

type ClipboardManagerPanelProps = {
	history: ClipboardEntry[];
	onCopyEntry: (entry: ClipboardEntry) => Promise<void>;
	onClearHistory: () => void;
	onCaptureFromSystem: () => Promise<void>;
};

function formatTimestamp(value: number): string {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) {
		return '--';
	}

	return date.toLocaleTimeString();
}

export function ClipboardManagerPanel({
	history,
	onCopyEntry,
	onClearHistory,
	onCaptureFromSystem,
}: ClipboardManagerPanelProps): JSX.Element {
	const stats = useMemo(() => {
		const totalChars = history.reduce((sum, entry) => sum + entry.text.length, 0);
		return {
			items: history.length,
			totalChars,
		};
	}, [history]);

	return (
		<section className='clipboard-panel'>
			<header className='clipboard-header'>
				<h3>Clipboard Manager</h3>
				<p>
					Items: {stats.items} · Characters: {stats.totalChars}
				</p>
			</header>

			<div className='clipboard-actions'>
				<button type='button' onClick={() => void onCaptureFromSystem()}>
					Capture From System
				</button>
				<button
					type='button'
					onClick={onClearHistory}
					disabled={history.length === 0}
				>
					Clear History
				</button>
			</div>

			{history.length === 0 ? (
				<p className='clipboard-empty'>No clipboard items yet. Copy text in any app to build history.</p>
			) : (
				<ul className='clipboard-list'>
					{history.map((entry) => (
						<li key={entry.id} className='clipboard-item'>
							<div className='clipboard-item-head'>
								<small>{formatTimestamp(entry.createdAt)}</small>
								<button
									type='button'
									onClick={() => {
										void onCopyEntry(entry);
									}}
								>
									Copy Again
								</button>
							</div>
							<pre>{entry.text}</pre>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
