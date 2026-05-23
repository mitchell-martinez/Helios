import { useEffect, useMemo, useRef, useState } from 'react';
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

type PathOperationResponse = {
	path: string;
};

type FilesAppPanelProps = {
	onOpenInEditor?: (path: string) => void;
	onOpenInImageEditor?: (path: string) => void;
};

type EntryKind = VfsEntry['kind'];

function isImagePath(path: string): boolean {
	return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(path);
}

function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}

	const tagName = target.tagName.toLowerCase();
	return (
		target.isContentEditable ||
		tagName === 'input' ||
		tagName === 'textarea' ||
		tagName === 'select'
	);
}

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

function resolvePathInput(currentPath: string, rawPath: string): string {
	const trimmed = rawPath.trim();
	if (trimmed.startsWith('/')) {
		return trimmed;
	}

	return joinPath(currentPath, trimmed);
}

function pathLeafName(path: string): string {
	const segments = path.split('/').filter(Boolean);
	return segments[segments.length - 1] ?? '';
}

function defaultCopyDestination(path: string, kind: EntryKind): string {
	const parent = parentPath(path);
	const leaf = pathLeafName(path);

	if (kind === 'directory') {
		return joinPath(parent, `${leaf || 'folder'}-copy`);
	}

	const lastDot = leaf.lastIndexOf('.');
	if (lastDot > 0 && lastDot < leaf.length - 1) {
		const base = leaf.slice(0, lastDot);
		const extension = leaf.slice(lastDot);
		return joinPath(parent, `${base}-copy${extension}`);
	}

	return joinPath(parent, `${leaf || 'file'}-copy`);
}

function pathContains(basePath: string, targetPath: string): boolean {
	if (basePath === targetPath) {
		return true;
	}

	return targetPath.startsWith(`${basePath}/`);
}

export function FilesAppPanel({ onOpenInEditor, onOpenInImageEditor }: FilesAppPanelProps): JSX.Element {
	const panelRef = useRef<HTMLDivElement | null>(null);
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
	const selectedFileIsImage = selectedFilePath ? isImagePath(selectedFilePath) : false;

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

	async function openEntryFile(path: string): Promise<void> {
		setSelectedFilePath(path);

		if (isImagePath(path)) {
			setFileContent('');
			setStatus(`Selected image ${path}. Open it in Image Editor.`);
			setError(null);
			return;
		}

		await openFile(path);
	}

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

	async function executeMovePath(input: {
		sourcePath: string;
		destinationPath: string;
		kind: EntryKind;
		verb: 'Moved' | 'Renamed';
	}): Promise<void> {
		if (input.sourcePath === input.destinationPath) {
			setError('Destination must be different from source');
			return;
		}

		try {
			const moved = await apiPost<
				PathOperationResponse,
				{ sourcePath: string; destinationPath: string }
			>('/api/files/move', {
				sourcePath: input.sourcePath,
				destinationPath: input.destinationPath,
			});

			const priorSelected = selectedFilePath;
			await loadDirectory(parentPath(moved.path));

			if (priorSelected && pathContains(input.sourcePath, priorSelected)) {
				if (input.kind === 'file') {
					await openEntryFile(moved.path);
				} else {
					setSelectedFilePath(null);
					setFileContent('');
				}
			}

			setStatus(`${input.verb} to ${moved.path}`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not move that path',
			);
		}
	}

	async function handleCopyPath(path: string, kind: EntryKind): Promise<void> {
		const requestedDestination = window.prompt(
			'Copy destination path',
			defaultCopyDestination(path, kind),
		);
		if (!requestedDestination) {
			return;
		}

		const destinationPath = resolvePathInput(currentPath, requestedDestination);
		if (destinationPath === path) {
			setError('Destination must be different from source');
			return;
		}

		try {
			const copied = await apiPost<
				PathOperationResponse,
				{ sourcePath: string; destinationPath: string }
			>('/api/files/copy', {
				sourcePath: path,
				destinationPath,
			});
			await loadDirectory(parentPath(copied.path));
			setStatus(`Copied to ${copied.path}`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not copy selected path',
			);
		}
	}

	async function handleMovePath(path: string, kind: EntryKind): Promise<void> {
		const requestedDestination = window.prompt('Move destination path', path);
		if (!requestedDestination) {
			return;
		}

		const destinationPath = resolvePathInput(currentPath, requestedDestination);
		await executeMovePath({
			sourcePath: path,
			destinationPath,
			kind,
			verb: 'Moved',
		});
	}

	async function handleRenamePath(path: string, kind: EntryKind): Promise<void> {
		const currentName = pathLeafName(path);
		const requestedName = window.prompt('Rename to', currentName);
		if (!requestedName) {
			return;
		}

		const trimmedName = requestedName.trim();
		if (!trimmedName) {
			setError('Name cannot be empty');
			return;
		}

		const destinationPath = trimmedName.startsWith('/')
			? trimmedName
			: joinPath(parentPath(path), trimmedName);

		await executeMovePath({
			sourcePath: path,
			destinationPath,
			kind,
			verb: 'Renamed',
		});
	}

	async function handleTouchPath(): Promise<void> {
		const requestedPath = window.prompt(
			'Create or update file path (touch)',
			joinPath(currentPath, 'untitled.txt'),
		);
		if (!requestedPath) {
			return;
		}

		const targetPath = resolvePathInput(currentPath, requestedPath);
		try {
			const touched = await apiPost<PathOperationResponse, { path: string }>(
				'/api/files/touch',
				{ path: targetPath },
			);
			await loadDirectory(parentPath(touched.path));
			setStatus(`Touched ${touched.path}`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not touch that path',
			);
		}
	}

	async function handleSaveFile(): Promise<void> {
		if (!selectedFilePath) {
			setError('Pick a file before saving');
			return;
		}

		if (isImagePath(selectedFilePath)) {
			setError('Image files are binary. Open them in Image Editor.');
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
			if (selectedFilePath && pathContains(path, selectedFilePath)) {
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

	async function handleCopySelectedPath(): Promise<void> {
		if (!selectedFilePath) {
			setError('Select a file before copying');
			return;
		}

		await handleCopyPath(selectedFilePath, 'file');
	}

	async function handleMoveSelectedPath(): Promise<void> {
		if (!selectedFilePath) {
			setError('Select a file before moving');
			return;
		}

		await handleMovePath(selectedFilePath, 'file');
	}

	async function handleRenameSelectedPath(): Promise<void> {
		if (!selectedFilePath) {
			setError('Select a file before renaming');
			return;
		}

		await handleRenamePath(selectedFilePath, 'file');
	}

	useEffect(() => {
		function handlePanelShortcuts(event: KeyboardEvent): void {
			const panel = panelRef.current;
			if (!panel) {
				return;
			}

			const active = document.activeElement;
			if (!active || !panel.contains(active)) {
				return;
			}

			const hasModifier = event.metaKey || event.ctrlKey;
			const key = event.key.toLowerCase();

			if (hasModifier && key === 's' && selectedFilePath && !selectedFileIsImage) {
				event.preventDefault();
				void handleSaveFile();
				return;
			}

			if (hasModifier && event.shiftKey && key === 't') {
				event.preventDefault();
				void handleTouchPath();
				return;
			}

			if (!selectedFilePath || isEditableTarget(event.target)) {
				return;
			}

			if (event.key === 'F2') {
				event.preventDefault();
				void handleRenameSelectedPath();
				return;
			}

			if (hasModifier && event.shiftKey && key === 'c') {
				event.preventDefault();
				void handleCopySelectedPath();
				return;
			}

			if (hasModifier && event.shiftKey && key === 'm') {
				event.preventDefault();
				void handleMoveSelectedPath();
				return;
			}

			if (event.key === 'Delete') {
				event.preventDefault();
				void handleDeletePath(selectedFilePath);
			}
		}

		window.addEventListener('keydown', handlePanelShortcuts);
		return () => {
			window.removeEventListener('keydown', handlePanelShortcuts);
		};
	}, [selectedFilePath, selectedFileIsImage, currentPath, fileContent]);

	function handleOpenInEditor(path: string): void {
		onOpenInEditor?.(path);
		setStatus(`Requested open in editor: ${path}`);
	}

	function handleOpenInImageEditor(path: string): void {
		onOpenInImageEditor?.(path);
		setStatus(`Requested open in image editor: ${path}`);
	}

	return (
		<div className='files-panel' ref={panelRef}>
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
					<button type='button' onClick={() => void handleTouchPath()}>
						Touch
					</button>
				</div>
			</div>
			<p className='files-shortcuts-hint'>
				Shortcuts: Ctrl/Cmd+S save, Ctrl/Cmd+Shift+T touch, F2 rename, Ctrl/Cmd+Shift+C copy, Ctrl/Cmd+Shift+M move, Delete remove.
			</p>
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

										void openEntryFile(entry.path);
									}}
								>
									{entry.kind === 'directory' ? `📁 ${entry.name}` : `📄 ${entry.name}`}
								</button>
								<div className='files-entry-actions'>
									{entry.kind === 'file' && isImagePath(entry.path) && onOpenInImageEditor && (
										<button
											type='button'
											onClick={() => handleOpenInImageEditor(entry.path)}
										>
											Image
										</button>
									)}
									{entry.kind === 'file' && !isImagePath(entry.path) && onOpenInEditor && (
										<button
											type='button'
											onClick={() => handleOpenInEditor(entry.path)}
										>
											Edit
										</button>
									)}
									<button type='button' onClick={() => void handleRenamePath(entry.path, entry.kind)}>
										Rename
									</button>
									<button type='button' onClick={() => void handleCopyPath(entry.path, entry.kind)}>
										Copy
									</button>
									<button type='button' onClick={() => void handleMovePath(entry.path, entry.kind)}>
										Move
									</button>
									<button type='button' onClick={() => void handleDeletePath(entry.path)}>
										Delete
									</button>
								</div>
							</li>
						))}
					</ul>
				</div>
				<div className='files-editor'>
					<p>{selectedEntry ? `Now editing ${selectedEntry.path}` : 'Choose a file to begin editing'}</p>
					{selectedFilePath && (
						<div className='files-selection-actions'>
							<button type='button' onClick={() => void handleRenameSelectedPath()}>
								Rename
							</button>
							<button type='button' onClick={() => void handleCopySelectedPath()}>
								Copy
							</button>
							<button type='button' onClick={() => void handleMoveSelectedPath()}>
								Move
							</button>
						</div>
					)}
					{selectedFilePath && selectedFileIsImage && onOpenInImageEditor && (
						<button type='button' onClick={() => handleOpenInImageEditor(selectedFilePath)}>
							Open In Image Editor
						</button>
					)}
					{selectedFilePath && !selectedFileIsImage && onOpenInEditor && (
						<button type='button' onClick={() => handleOpenInEditor(selectedFilePath)}>
							Open In Editor App
						</button>
					)}
					<textarea
						value={fileContent}
						onChange={(event) => setFileContent(event.target.value)}
						disabled={!selectedFilePath || selectedFileIsImage}
						placeholder={selectedFileIsImage ? 'Binary image selected. Open in Image Editor.' : undefined}
					/>
					<button
						type='button'
						onClick={() => void handleSaveFile()}
						disabled={!selectedFilePath || selectedFileIsImage}
					>
						Save
					</button>
				</div>
			</div>
		</div>
	);
}
