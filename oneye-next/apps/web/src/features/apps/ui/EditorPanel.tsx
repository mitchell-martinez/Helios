import { useState } from 'react';

type EditorFile = {
	name: string;
	content: string;
	lastModified: number;
};

export function EditorPanel(): JSX.Element {
	const [files, setFiles] = useState<EditorFile[]>([
		{ name: 'welcome.txt', content: '# Welcome\n\nStart writing your next idea here.', lastModified: Date.now() },
	]);
	const [currentFile, setCurrentFile] = useState<EditorFile>(
		files[0] ?? { name: 'untitled.txt', content: '', lastModified: Date.now() },
	);
	const [newFileName, setNewFileName] = useState('');
	const [isCreating, setIsCreating] = useState(false);

	function handleCreateFile(): void {
		const trimmed = newFileName.trim();
		if (!trimmed) return;

		const filename = trimmed.endsWith('.txt') ? trimmed : `${trimmed}.txt`;

		// Check if file already exists
		if (files.some((f) => f.name === filename)) {
			alert('File already exists');
			return;
		}

		const newFile: EditorFile = {
			name: filename,
			content: '',
			lastModified: Date.now(),
		};

		setFiles([...files, newFile]);
		setCurrentFile(newFile);
		setNewFileName('');
		setIsCreating(false);
	}

	function handleSave(): void {
		setFiles((prev) =>
			prev.map((file) =>
				file.name === currentFile.name
					? { ...file, content: currentFile.content, lastModified: Date.now() }
					: file,
			),
		);
	}

	function handleDelete(name: string): void {
		if (!confirm(`Delete ${name}?`)) return;

		const remaining = files.filter((f) => f.name !== name);
		setFiles(remaining);

		if (currentFile.name === name && remaining.length > 0) {
			setCurrentFile(remaining[0] ?? { name: 'untitled.txt', content: '', lastModified: Date.now() });
		}
	}

	return (
		<div
			style={{
				padding: '1rem',
				height: '100%',
				display: 'grid',
				gridTemplateColumns: '220px 1fr',
				gap: '1rem',
				background: 'rgba(19, 24, 31, 0.45)',
			}}
		>
			{/* File sidebar */}
			<div
				style={{
					display: 'grid',
					gridTemplateRows: 'auto auto 1fr',
					gap: '0.75rem',
					background: 'rgba(21, 26, 34, 0.62)',
					borderRadius: '12px',
					padding: '0.75rem',
					border: '1px solid rgba(255, 255, 255, 0.12)',
					minHeight: 0,
				}}
			>
				<h3 style={{ margin: 0, fontSize: '0.9rem' }}>Documents</h3>

				{!isCreating ? (
					<button
						onClick={() => setIsCreating(true)}
						style={{
							padding: '0.4rem 0.6rem',
							backgroundColor: 'var(--color-accent)',
							color: 'var(--color-accent-contrast)',
							border: 0,
							borderRadius: '4px',
							cursor: 'pointer',
							fontSize: '0.85rem',
						}}
					>
							+ New Document
					</button>
				) : (
					<div style={{ display: 'grid', gap: '0.4rem' }}>
						<input
							autoFocus
							type='text'
							value={newFileName}
							onChange={(e) => setNewFileName(e.target.value)}
							placeholder='my-document.txt'
							onKeyDown={(e) => {
								if (e.key === 'Enter') handleCreateFile();
								if (e.key === 'Escape') setIsCreating(false);
							}}
							style={{
								padding: '0.4rem',
								border: '1px solid rgba(255, 255, 255, 0.2)',
								background: 'rgba(8, 12, 16, 0.8)',
								color: 'var(--color-text)',
								borderRadius: '8px',
								fontSize: '0.85rem',
							}}
						/>
						<div style={{ display: 'flex', gap: '0.3rem' }}>
							<button
								onClick={handleCreateFile}
								style={{
									flex: 1,
									padding: '0.3rem',
									backgroundColor: 'var(--color-accent)',
									color: 'var(--color-accent-contrast)',
									border: 0,
									borderRadius: '3px',
									cursor: 'pointer',
									fontSize: '0.75rem',
								}}
							>
								Add
							</button>
							<button
								onClick={() => setIsCreating(false)}
								style={{
									flex: 1,
									padding: '0.3rem',
									backgroundColor: 'rgba(255, 255, 255, 0.18)',
									color: 'var(--color-text)',
									border: 0,
									borderRadius: '3px',
									cursor: 'pointer',
									fontSize: '0.75rem',
								}}
							>
								Cancel
							</button>
						</div>
					</div>
				)}

				<ul
					style={{
						margin: 0,
						padding: 0,
						listStyle: 'none',
						display: 'grid',
						gap: '0.4rem',
						overflow: 'auto',
						minHeight: 0,
					}}
				>
					{files.map((file) => (
						<li key={file.name} style={{ display: 'flex', gap: '0.3rem' }}>
							<button
								onClick={() => setCurrentFile(file)}
								style={{
									flex: 1,
									padding: '0.4rem 0.6rem',
									backgroundColor: currentFile.name === file.name ? 'var(--color-accent)' : 'rgba(255, 255, 255, 0.08)',
									color: currentFile.name === file.name ? 'var(--color-accent-contrast)' : 'var(--color-text)',
									border: 0,
									borderRadius: '3px',
									cursor: 'pointer',
									fontSize: '0.85rem',
									textAlign: 'left',
									overflow: 'hidden',
									textOverflow: 'ellipsis',
									whiteSpace: 'nowrap',
								}}
							>
								{file.name}
							</button>
							<button
								onClick={() => handleDelete(file.name)}
								style={{
									padding: '0.4rem 0.5rem',
									backgroundColor: '#b94b4b',
									color: 'white',
									border: 0,
									borderRadius: '3px',
									cursor: 'pointer',
									fontSize: '0.75rem',
									minWidth: '1.8rem',
								}}
							>
								✕
							</button>
						</li>
					))}
				</ul>
			</div>

			{/* Editor */}
			<div
				style={{
					display: 'grid',
					gridTemplateRows: 'auto 1fr auto',
					gap: '0.75rem',
					minHeight: 0,
				}}
			>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
								<h2 style={{ margin: 0 }}>{currentFile.name}</h2>
					<button
						onClick={handleSave}
						style={{
							padding: '0.5rem 1rem',
										backgroundColor: 'var(--color-accent)',
										color: 'var(--color-accent-contrast)',
							border: 0,
										borderRadius: '8px',
							cursor: 'pointer',
						}}
					>
						Save
					</button>
				</div>

				<textarea
					value={currentFile.content}
					onChange={(e) => setCurrentFile({ ...currentFile, content: e.target.value })}
					placeholder='Start writing...'
					style={{
						width: '100%',
						height: '100%',
						minHeight: 0,
						padding: '0.75rem',
						fontFamily: 'monospace',
						fontSize: '0.9rem',
						border: '1px solid rgba(255, 255, 255, 0.16)',
						borderRadius: '10px',
						background: 'rgba(8, 12, 16, 0.78)',
						color: 'var(--color-text)',
						resize: 'none',
					}}
				/>

				<div style={{ fontSize: '0.85rem', color: '#666' }}>
					Modified: {new Date(currentFile.lastModified).toLocaleString()}
				</div>
			</div>
		</div>
	);
}

