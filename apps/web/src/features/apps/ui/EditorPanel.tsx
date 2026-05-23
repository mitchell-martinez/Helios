import { useEffect, useMemo, useState } from 'react';
import {
	ApiError,
	apiDelete,
	apiGet,
	apiPost,
	apiPut,
} from '../../../shared/api/client';

type VfsEntry = {
	name: string;
	path: string;
	kind: 'file' | 'directory';
	size: number;
	modifiedAt: string;
};

type DirectoryResponse = {
	path: string;
	entries: VfsEntry[];
};

type FileContentResponse = {
	path: string;
	content: string;
};

type EditorOpenRequest = {
	path: string;
	token: number;
};

type EditorPanelProps = {
	openRequest?: EditorOpenRequest | null;
};

function parentPath(path: string): string {
	if (path === '/' || path === '') {
		return '/';
	}

	const segments = path.split('/').filter(Boolean);
	segments.pop();
	if (segments.length === 0) {
		return '/';
	}

	return `/${segments.join('/')}`;
}

function joinPath(basePath: string, name: string): string {
	const baseSegments = basePath.split('/').filter(Boolean);
	return `/${[...baseSegments, name].join('/')}`;
}

function getLanguageLabel(path: string | null): string {
	if (!path) {
		return 'Plain Text';
	}

	const extension = path.split('.').pop()?.toLowerCase();
switch (extension) {
		case 'ts':
		case 'tsx':
			return 'TypeScript';
		case 'js':
		case 'jsx':
			return 'JavaScript';
		case 'json':
			return 'JSON';
		case 'md':
			return 'Markdown';
		case 'css':
			return 'CSS';
		case 'html':
			return 'HTML';
		case 'py':
			return 'Python';
		case 'sh':
			return 'Shell';
		default:
			return extension ? extension.toUpperCase() : 'Plain Text';
	}
}

export function EditorPanel({ openRequest = null }: EditorPanelProps): JSX.Element {
	const [currentPath, setCurrentPath] = useState<string>('/');
	const [entries, setEntries] = useState<VfsEntry[]>([]);
	const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
	const [fileContent, setFileContent] = useState<string>('');
	const [savedContent, setSavedContent] = useState<string>('');
	const [status, setStatus] = useState<string>('');
	const [error, setError] = useState<string | null>(null);
	const [loadingDirectory, setLoadingDirectory] = useState<boolean>(false);
	const [loadingFile, setLoadingFile] = useState<boolean>(false);
	const [newFileName, setNewFileName] = useState<string>('');
	const [newFolderName, setNewFolderName] = useState<string>('');
	const [lastOpenRequestToken, setLastOpenRequestToken] = useState<number | null>(
		null,
	);

	const selectedEntry = useMemo(
		() => entries.find((entry) => entry.path === selectedFilePath) ?? null,
		[entries, selectedFilePath],
	);

	const isDirty = useMemo(
		() => selectedFilePath !== null && fileContent !== savedContent,
		[selectedFilePath, fileContent, savedContent],
	);

	async function loadDirectory(path: string): Promise<void> {
		setLoadingDirectory(true);
		setError(null);

		try {
			const directory = await apiGet<DirectoryResponse>(
				`/api/files?path=${encodeURIComponent(path)}`,
			);
			setCurrentPath(directory.path || '/');
			setEntries(directory.entries);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not read this folder',
			);
		} finally {
			setLoadingDirectory(false);
		}
	}

	useEffect(() => {
		void loadDirectory('/');
	}, []);

	async function openFile(path: string): Promise<void> {
		if (
			isDirty &&
			selectedFilePath &&
			selectedFilePath !== path &&
			!window.confirm('You have unsaved changes. Discard and open another file?')
		) {
			return;
		}

		setLoadingFile(true);
		setError(null);
		setStatus('');
		try {
			const directoryPath = parentPath(path);
			if (directoryPath !== currentPath) {
				await loadDirectory(directoryPath);
			}

			const content = await apiGet<FileContentResponse>(
				`/api/files/content?path=${encodeURIComponent(path)}`,
			);
			setSelectedFilePath(content.path);
			setFileContent(content.content);
			setSavedContent(content.content);
			setStatus(`Opened ${content.path}`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not open this file',
			);
		} finally {
			setLoadingFile(false);
		}
	}

	useEffect(() => {
		if (!openRequest || openRequest.token === lastOpenRequestToken) {
			return;
		}

		setLastOpenRequestToken(openRequest.token);
		void openFile(openRequest.path);
	}, [openRequest, lastOpenRequestToken, selectedFilePath, isDirty]);

	async function handleCreateFile(): Promise<void> {
		const trimmed = newFileName.trim();
		if (!trimmed) {
			return;
		}

		const targetPath = joinPath(currentPath, trimmed);
		try {
			await apiPut<{ path: string }, { path: string; content: string }>(
				'/api/files/content',
				{ path: targetPath, content: '' },
			);
			setNewFileName('');
			setStatus(`Created ${targetPath}`);
			await loadDirectory(currentPath);
			await openFile(targetPath);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not create file',
			);
		}
	}

	async function handleCreateFolder(): Promise<void> {
		const trimmed = newFolderName.trim();
		if (!trimmed) {
			return;
		}

		const targetPath = joinPath(currentPath, trimmed);
		try {
			await apiPost<{ path: string }, { path: string }>('/api/files/folder', {
				path: targetPath,
			});
			setNewFolderName('');
			setStatus(`Created folder ${targetPath}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not create folder',
			);
		}
	}

	async function handleSave(): Promise<void> {
		if (!selectedFilePath) {
			setError('Choose a file before saving');
			return;
		}

		try {
			await apiPut<{ path: string }, { path: string; content: string }>(
				'/api/files/content',
				{
					path: selectedFilePath,
					content: fileContent,
				},
			);
			setSavedContent(fileContent);
			setStatus(`Saved ${selectedFilePath}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			setError(
				requestError instanceof Error ? requestError.message : 'Could not save file',
			);
		}
	}

	async function handleDeletePath(path: string): Promise<void> {
		if (!window.confirm(`Delete ${path}?`)) {
			return;
		}

		try {
			await apiDelete<{ success: boolean }>(`/api/files?path=${encodeURIComponent(path)}`);
			if (selectedFilePath === path) {
				setSelectedFilePath(null);
				setFileContent('');
				setSavedContent('');
			}
			setStatus(`Deleted ${path}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			const message =
				requestError instanceof ApiError
					? requestError.message
					: 'Could not delete that path';
			setError(message);
		}
	}

	return (
		<div className='editor-panel'>
			<section className='editor-sidebar'>
				<div className='editor-sidebar-header'>
					<strong>{currentPath}</strong>
					<div className='editor-toolbar-actions'>
						<button
							type='button'
							onClick={() => void loadDirectory(parentPath(currentPath))}
						>
							Up
						</button>
						<button type='button' onClick={() => void loadDirectory(currentPath)}>
							Refresh
						</button>
					</div>
				</div>
				<div className='editor-creation'>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							void handleCreateFile();
						}}
					>
						<input
							type='text'
							placeholder='new-file.ts'
							value={newFileName}
							onChange={(event) => setNewFileName(event.target.value)}
						/>
						<button type='submit'>New File</button>
					</form>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							void handleCreateFolder();
						}}
					>
						<input
							type='text'
							placeholder='new-folder'
							value={newFolderName}
							onChange={(event) => setNewFolderName(event.target.value)}
						/>
						<button type='submit'>New Folder</button>
					</form>
				</div>
				{error && <p className='error'>{error}</p>}
				{status && <p>{status}</p>}
				<ul className='editor-entry-list'>
					{loadingDirectory && <li>Loading folders...</li>}
					{entries.map((entry) => (
						<li key={entry.path}>
							<button
								type='button'
								className={selectedFilePath === entry.path ? 'is-selected' : ''}
								onClick={() => {
									if (entry.kind === 'directory') {
										void loadDirectory(entry.path);
										return;
									}
									void openFile(entry.path);
								}}
							>
								{entry.kind === 'directory' ? `📁 ${entry.name}` : `📄 ${entry.name}`}
							</button>
							<button type='button' onClick={() => void handleDeletePath(entry.path)}>
								Delete
							</button>
						</li>
					))}
				</ul>
			</section>
			<section className='editor-workspace'>
				<div className='editor-workspace-header'>
					<div>
						<h2>
							{selectedFilePath ?? 'Choose a file to start editing'}
						</h2>
						<p>
							{selectedEntry
								? `${selectedEntry.size} bytes • updated ${new Date(selectedEntry.modifiedAt).toLocaleString()}`
								: 'No file selected'}
						</p>
					</div>
					<div className='editor-workspace-actions'>
						<span className='editor-language'>{getLanguageLabel(selectedFilePath)}</span>
						<button
							type='button'
							onClick={() => void handleSave()}
							disabled={!selectedFilePath || !isDirty}
						>
							Save
						</button>
					</div>
				</div>
				<textarea
					value={fileContent}
					onChange={(event) => setFileContent(event.target.value)}
					disabled={!selectedFilePath || loadingFile}
					placeholder={selectedFilePath ? 'Start editing...' : 'Pick a document in the sidebar'}
				/>
				<div className='editor-footer'>
					<span>{isDirty ? 'Unsaved changes' : 'All changes saved'}</span>
					<button
						type='button'
						onClick={() => {
							if (selectedFilePath) {
								void handleDeletePath(selectedFilePath);
							}
						}}
						disabled={!selectedFilePath}
					>
						Delete File
					</button>
				</div>
			</section>
		</div>
	);
}

