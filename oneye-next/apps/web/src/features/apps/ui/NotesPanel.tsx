import { useState } from 'react';

type Note = {
	id: string;
	title: string;
	content: string;
	created: number;
	updated: number;
};

export function NotesPanel(): JSX.Element {
	const [notes, setNotes] = useState<Note[]>([
		{
			id: '1',
			title: 'Welcome',
			content: 'Welcome to Notes. Pick a note to update it, or start a fresh one.',
			created: Date.now(),
			updated: Date.now(),
		},
	]);
	const [selectedId, setSelectedId] = useState<string>('1');
	const [searchTerm, setSearchTerm] = useState('');

	const selectedNote = notes.find((n) => n.id === selectedId);

	function createNote(): void {
		const newNote: Note = {
			id: String(Date.now()),
			title: 'Untitled Note',
			content: '',
			created: Date.now(),
			updated: Date.now(),
		};
		setNotes([newNote, ...notes]);
		setSelectedId(newNote.id);
	}

	function deleteNote(id: string): void {
		if (!confirm('Delete this note?')) return;

		const remaining = notes.filter((n) => n.id !== id);
		setNotes(remaining);

		if (selectedId === id && remaining.length > 0) {
			const next = remaining[0];
			if (next) {
				setSelectedId(next.id);
			}
		}
	}

	function updateNote(
		id: string,
		updates: { title?: string; content?: string }
	): void {
		setNotes((prev) =>
			prev.map((note) =>
				note.id === id
					? { ...note, ...updates, updated: Date.now() }
					: note,
			),
		);
	}

	const filteredNotes = notes.filter(
		(note) =>
			note.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
			note.content.toLowerCase().includes(searchTerm.toLowerCase()),
	);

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
			{/* Sidebar */}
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
				<h3 style={{ margin: 0, fontSize: '0.9rem' }}>Notes</h3>

				<div style={{ display: 'flex', gap: '0.4rem' }}>
					<button
						onClick={createNote}
						style={{
							flex: 1,
							padding: '0.4rem',
							backgroundColor: 'var(--color-accent)',
							color: 'var(--color-accent-contrast)',
							border: 0,
							borderRadius: '4px',
							cursor: 'pointer',
							fontSize: '0.85rem',
						}}
					>
						+ New
					</button>
				</div>

				<div style={{ display: 'grid', gap: '0.5rem', minHeight: 0, overflow: 'auto' }}>
					<input
						type='text'
						placeholder='Search notes...'
						value={searchTerm}
						onChange={(e) => setSearchTerm(e.target.value)}
						style={{
							padding: '0.4rem',
							border: '1px solid rgba(255, 255, 255, 0.2)',
							borderRadius: '8px',
							background: 'rgba(8, 12, 16, 0.8)',
							color: 'var(--color-text)',
							fontSize: '0.85rem',
						}}
					/>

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
						{filteredNotes.map((note) => (
							<li key={note.id}>
								<button
									onClick={() => setSelectedId(note.id)}
									style={{
										width: '100%',
										padding: '0.5rem 0.6rem',
										backgroundColor:
											selectedId === note.id ? 'var(--color-accent)' : 'rgba(255, 255, 255, 0.08)',
										color: selectedId === note.id ? 'var(--color-accent-contrast)' : 'var(--color-text)',
										border: 0,
										borderRadius: '3px',
										cursor: 'pointer',
										fontSize: '0.85rem',
										textAlign: 'left',
										overflow: 'hidden',
										textOverflow: 'ellipsis',
										whiteSpace: 'nowrap',
									}}
									title={note.title}
								>
									{note.title}
								</button>
							</li>
						))}
					</ul>
				</div>
			</div>

			{/* Editor */}
			{selectedNote && (
				<div
					style={{
						display: 'grid',
						gridTemplateRows: 'auto auto 1fr auto',
						gap: '0.75rem',
						minHeight: 0,
					}}
				>
					<div
						style={{
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
						}}
					>
						<h2 style={{ margin: 0 }}>Writing Space</h2>
						<button
							onClick={() => deleteNote(selectedNote.id)}
							style={{
								padding: '0.5rem 1rem',
								backgroundColor: '#b94b4b',
								color: 'white',
								border: 0,
								borderRadius: '4px',
								cursor: 'pointer',
							}}
						>
							Delete
						</button>
					</div>

					<input
						type='text'
						value={selectedNote.title}
						onChange={(e) => updateNote(selectedNote.id, { title: e.target.value })}
						style={{
							padding: '0.6rem',
							border: '1px solid rgba(255, 255, 255, 0.16)',
							borderRadius: '10px',
							background: 'rgba(8, 12, 16, 0.78)',
							color: 'var(--color-text)',
							fontSize: '1rem',
							fontWeight: 'bold',
						}}
						placeholder='Note title...'
					/>

					<textarea
						value={selectedNote.content}
						onChange={(e) => updateNote(selectedNote.id, { content: e.target.value })}
						placeholder='Start writing...'
						style={{
							width: '100%',
							height: '100%',
							minHeight: 0,
							padding: '0.75rem',
							fontFamily: 'sans-serif',
							fontSize: '0.95rem',
							border: '1px solid rgba(255, 255, 255, 0.16)',
							borderRadius: '10px',
							background: 'rgba(8, 12, 16, 0.78)',
							color: 'var(--color-text)',
							resize: 'none',
						}}
					/>

					<div style={{ fontSize: '0.75rem', color: 'var(--color-text-subtle)' }}>
						<div>
							Created:{' '}
							{new Date(selectedNote.created).toLocaleString()}
						</div>
						<div>
							Updated:{' '}
							{new Date(selectedNote.updated).toLocaleString()}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
