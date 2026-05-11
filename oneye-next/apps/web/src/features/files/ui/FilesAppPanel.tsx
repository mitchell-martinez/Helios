import { useEffect, useMemo, useState } from 'react';
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from '../../../shared/api/client';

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

export function FilesAppPanel(): JSX.Element {
	const [currentPath, setCurrentPath] = useState<string>('/');
	const [entries, setEntries] = useState<VfsEntry[]>([]);
	const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
	const [fileContent, setFileContent] = useState<string>('');
	const [status, setStatus] = useState<string>('');
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState<boolean>(false);

	const selectedEntry = useMemo(
		() => entries.find((entry) => entry.path === selectedFilePath) ?? null,
		[entries, selectedFilePath],
	);

	async function loadDirectory(path: string): Promise<void> {
		setLoading(true);
		setError(null);
		setStatus('');

		try {
			const directory = await apiGet<DirectoryResponse>(
				`/api/files?path=${encodeURIComponent(path)}`,
			);
			setCurrentPath(directory.path || '/');
			setEntries(directory.entries);
		} catch (requestError) {
			const message =
				requestError instanceof Error ? requestError.message : 'Could not open this folder';
			setError(message);
		} finally {
			setLoading(false);
		}
	}

	useEffect(() => {
		void loadDirectory('/');
	}, []);

	async function openFile(path: string): Promise<void> {
		setLoading(true);
		setError(null);
		setStatus('');
		try {
			const content = await apiGet<FileContentResponse>(
				`/api/files/content?path=${encodeURIComponent(path)}`,
			);
			setSelectedFilePath(content.path);
			setFileContent(content.content);
			setStatus(`Opened ${content.path}`);
		} catch (requestError) {
			setError(
				requestError instanceof Error ? requestError.message : 'Could not open this file',
			);
		} finally {
			setLoading(false);
		}
	}

	async function handleCreateFolder(): Promise<void> {
		const folderName = window.prompt('Name your new folder');
		if (!folderName) {
			return;
		}

		try {
			await apiPost<{ path: string }, { path: string }>('/api/files/folder', {
				path: joinPath(currentPath, folderName),
			});
			setStatus(`Created folder: ${folderName}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not create that folder',
			);
		}
	}

	async function handleCreateFile(): Promise<void> {
		const fileName = window.prompt('Name your new file (for example notes.txt)');
		if (!fileName) {
			return;
		}

		const targetPath = joinPath(currentPath, fileName);
		try {
			await apiPut<{ path: string }, { path: string; content: string }>(
				'/api/files/content',
				{
					path: targetPath,
					content: '',
				},
			);
			setSelectedFilePath(targetPath);
			setFileContent('');
			setStatus(`Created file: ${targetPath}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not create that file',
			);
		}
	}

	async function handleSaveFile(): Promise<void> {
		if (!selectedFilePath) {
			setError('Pick a file before saving');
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
			setStatus(`Saved ${selectedFilePath}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			setError(
				requestError instanceof Error ? requestError.message : 'Could not save your changes',
			);
		}
	}

	async function handleDeletePath(path: string): Promise<void> {
		if (!window.confirm(`Remove ${path}?`)) {
			return;
		}

		try {
			await apiDelete<{ success: boolean }>(
				`/api/files?path=${encodeURIComponent(path)}`,
			);
			if (selectedFilePath === path) {
				setSelectedFilePath(null);
				setFileContent('');
			}
			setStatus(`Removed ${path}`);
			await loadDirectory(currentPath);
		} catch (requestError) {
			const message =
				requestError instanceof ApiError
					? requestError.message
					: 'Could not remove that item';
			setError(message);
		}
	}

	return (
		<div className='files-panel'>
			<div className='files-toolbar'>
				<strong>{currentPath}</strong>
				<div className='files-toolbar-actions'>
					<button type='button' onClick={() => void loadDirectory(parentPath(currentPath))}>
						Back
					</button>
					<button type='button' onClick={() => void loadDirectory(currentPath)}>
						Refresh
					</button>
					<button type='button' onClick={() => void handleCreateFolder()}>
						New Folder
					</button>
					<button type='button' onClick={() => void handleCreateFile()}>
						New Document
					</button>
				</div>
			</div>
			<div className='files-layout'>
				<div className='files-list'>
					{loading && <p>Loading...</p>}
					{error && <p className='error'>{error}</p>}
					{status && <p>{status}</p>}
					<ul>
						{entries.map((entry) => (
							<li key={entry.path}>
								<button
									type='button'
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
				</div>
				<div className='files-editor'>
					<p>{selectedEntry ? `Now editing ${selectedEntry.path}` : 'Choose a file to begin editing'}</p>
					<textarea
						value={fileContent}
						onChange={(event) => setFileContent(event.target.value)}
						disabled={!selectedFilePath}
					/>
					<button type='button' onClick={() => void handleSaveFile()} disabled={!selectedFilePath}>
						Save
					</button>
				</div>
			</div>
		</div>
	);
}
