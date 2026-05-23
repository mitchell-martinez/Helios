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

type FileBlobResponse = {
	path: string;
	contentBase64: string;
	mimeType: string;
	sizeBytes: number;
};

type PathOperationResponse = {
	path: string;
};

type FilesAppPanelProps = {
	onOpenInEditor?: (path: string) => void;
	onOpenInImageEditor?: (path: string) => void;
	onOpenWithDefault?: (path: string) => void;
	onOpenWithApp?: (path: string, appId: string) => void;
	openWithApps?: Array<{ id: string; name: string }>;
};

type EntryKind = VfsEntry['kind'];
type SortKey = 'name' | 'modifiedAt' | 'size' | 'kind';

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

function formatSize(size: number): string {
	if (!Number.isFinite(size) || size <= 0) {
		return '--';
	}

	const units = ['B', 'KB', 'MB', 'GB'];
	let value = size;
	let unitIndex = 0;
	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024;
		unitIndex += 1;
	}

	return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

function formatModified(value: string): string {
	if (!value) {
		return '--';
	}

	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) {
		return value;
	}

	return parsed.toLocaleString();
}

export function FilesAppPanel({
	onOpenInEditor,
	onOpenInImageEditor,
	onOpenWithDefault,
	onOpenWithApp,
	openWithApps = [],
}: FilesAppPanelProps): JSX.Element {
	const panelRef = useRef<HTMLDivElement | null>(null);
	const [currentPath, setCurrentPath] = useState<string>('/');
	const [pathInput, setPathInput] = useState<string>('/');
	const [entries, setEntries] = useState<VfsEntry[]>([]);
	const [selectedPath, setSelectedPath] = useState<string | null>(null);
	const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
	const [fileContent, setFileContent] = useState<string>('');
	const [imagePreviewDataUrl, setImagePreviewDataUrl] = useState<string | null>(null);
	const [status, setStatus] = useState<string>('');
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState<boolean>(false);
	const [sortKey, setSortKey] = useState<SortKey>('name');
	const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
	const [openWithAppId, setOpenWithAppId] = useState<string>('');

	const selectedEntry = useMemo(
		() => entries.find((entry) => entry.path === selectedPath) ?? null,
		[entries, selectedPath],
	);

	const sortedEntries = useMemo(() => {
		const list = [...entries];
		list.sort((left, right) => {
			if (left.kind !== right.kind) {
				return left.kind === 'directory' ? -1 : 1;
			}

			let compareValue = 0;
			if (sortKey === 'name') {
				compareValue = left.name.localeCompare(right.name);
			} else if (sortKey === 'modifiedAt') {
				compareValue = left.modifiedAt.localeCompare(right.modifiedAt);
			} else if (sortKey === 'size') {
				compareValue = left.size - right.size;
			} else {
				compareValue = left.kind.localeCompare(right.kind);
			}

			return sortDirection === 'asc' ? compareValue : -compareValue;
		});

		return list;
	}, [entries, sortDirection, sortKey]);

	const selectedFileIsImage = selectedFilePath ? isImagePath(selectedFilePath) : false;

	useEffect(() => {
		if (openWithApps.length === 0) {
			setOpenWithAppId('');
			return;
		}

		setOpenWithAppId((current) => {
			if (current && openWithApps.some((app) => app.id === current)) {
				return current;
			}
			return openWithApps[0]?.id ?? '';
		});
	}, [openWithApps]);

	async function loadDirectory(path: string): Promise<void> {
		setLoading(true);
		setError(null);
		setStatus('');

		try {
			const directory = await apiGet<DirectoryResponse>(
				`/api/files?path=${encodeURIComponent(path)}`,
			);
			setCurrentPath(directory.path || '/');
			setPathInput(directory.path || '/');
			setEntries(directory.entries);
			setSelectedPath((previousSelected) =>
				directory.entries.some((entry) => entry.path === previousSelected)
					? previousSelected
					: null,
			);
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
		setSelectedPath(path);
		setSelectedFilePath(path);

		if (isImagePath(path)) {
			await openImagePreview(path);
			return;
		}

		await openFile(path);
	}

	async function openImagePreview(path: string): Promise<void> {
		setLoading(true);
		setError(null);
		setStatus('');
		try {
			const image = await apiGet<FileBlobResponse>(
				`/api/files/blob?path=${encodeURIComponent(path)}`,
			);
			setImagePreviewDataUrl(
				`data:${image.mimeType};base64,${image.contentBase64}`,
			);
			setFileContent('');
			setStatus(`Previewing image ${path}`);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not load image preview',
			);
			setImagePreviewDataUrl(null);
		} finally {
			setLoading(false);
		}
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
			setImagePreviewDataUrl(null);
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
			setSelectedPath(targetPath);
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
			setSelectedPath(moved.path);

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
				setImagePreviewDataUrl(null);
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

			if (!selectedPath || isEditableTarget(event.target)) {
				return;
			}

			if (event.key === 'F2') {
				event.preventDefault();
				if (selectedEntry) {
					void handleRenamePath(selectedEntry.path, selectedEntry.kind);
				}
				return;
			}

			if (hasModifier && event.shiftKey && key === 'c' && selectedEntry) {
				event.preventDefault();
				void handleCopyPath(selectedEntry.path, selectedEntry.kind);
				return;
			}

			if (hasModifier && event.shiftKey && key === 'm' && selectedEntry) {
				event.preventDefault();
				void handleMovePath(selectedEntry.path, selectedEntry.kind);
				return;
			}

			if (event.key === 'Delete') {
				event.preventDefault();
				void handleDeletePath(selectedPath);
			}
		}

		window.addEventListener('keydown', handlePanelShortcuts);
		return () => {
			window.removeEventListener('keydown', handlePanelShortcuts);
		};
	}, [selectedEntry, selectedFilePath, selectedFileIsImage, selectedPath]);

	function breadcrumbs(path: string): Array<{ label: string; path: string }> {
		if (path === '/' || path.trim() === '') {
			return [{ label: 'This PC', path: '/' }];
		}

		const segments = path.split('/').filter(Boolean);
		const result: Array<{ label: string; path: string }> = [
			{ label: 'This PC', path: '/' },
		];
		let running = '';
		for (const segment of segments) {
			running = `${running}/${segment}`;
			result.push({
				label: segment,
				path: running,
			});
		}

		return result;
	}

	function handleSort(nextSortKey: SortKey): void {
		if (sortKey === nextSortKey) {
			setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'));
			return;
		}

		setSortKey(nextSortKey);
		setSortDirection('asc');
	}

	function handleOpenInEditor(path: string): void {
		onOpenInEditor?.(path);
		setStatus(`Requested open in editor: ${path}`);
	}

	function handleOpenInImageEditor(path: string): void {
		onOpenInImageEditor?.(path);
		setStatus(`Requested open in image editor: ${path}`);
	}

	function handleOpenWithDefault(path: string): void {
		onOpenWithDefault?.(path);
		setStatus(`Opened with default app: ${path}`);
	}

	function handleOpenWithApp(path: string, appId: string): void {
		onOpenWithApp?.(path, appId);
		const appName = openWithApps.find((app) => app.id === appId)?.name ?? appId;
		setStatus(`Opened with ${appName}: ${path}`);
	}

	return (
		<div className='files-panel' ref={panelRef}>
			<div className='files-explorer-header'>
				<div className='files-command-bar'>
					<button type='button' onClick={() => void loadDirectory(parentPath(currentPath))}>
						Up
					</button>
					<button type='button' onClick={() => void loadDirectory(currentPath)}>
						Refresh
					</button>
					<button type='button' onClick={() => void handleCreateFolder()}>
						New Folder
					</button>
					<button type='button' onClick={() => void handleCreateFile()}>
						New File
					</button>
					<button type='button' onClick={() => void handleTouchPath()}>
						Touch
					</button>
					{selectedEntry && (
						<>
							<button
								type='button'
								onClick={() => void handleRenamePath(selectedEntry.path, selectedEntry.kind)}
							>
								Rename
							</button>
							<button
								type='button'
								onClick={() => void handleCopyPath(selectedEntry.path, selectedEntry.kind)}
							>
								Copy
							</button>
							<button
								type='button'
								onClick={() => void handleMovePath(selectedEntry.path, selectedEntry.kind)}
							>
								Move
							</button>
							<button
								type='button'
								onClick={() => void handleDeletePath(selectedEntry.path)}
							>
								Delete
							</button>
						</>
					)}
				</div>
				<div className='files-address-row'>
					<div className='files-breadcrumbs'>
						{breadcrumbs(currentPath).map((crumb) => (
							<button
								type='button'
								key={crumb.path}
								onClick={() => {
									void loadDirectory(crumb.path);
								}}
							>
								{crumb.label}
							</button>
						))}
					</div>
					<form
						className='files-path-form'
						onSubmit={(event) => {
							event.preventDefault();
							void loadDirectory(resolvePathInput(currentPath, pathInput));
						}}
					>
						<input
							type='text'
							value={pathInput}
							onChange={(event) => setPathInput(event.target.value)}
							aria-label='Address'
						/>
						<button type='submit'>Go</button>
					</form>
				</div>
			</div>

			<p className='files-shortcuts-hint'>
				Shortcuts: Ctrl/Cmd+S save, Ctrl/Cmd+Shift+T touch, F2 rename, Ctrl/Cmd+Shift+C copy, Ctrl/Cmd+Shift+M move, Delete remove.
			</p>

			<div className='files-layout'>
				<aside className='files-nav-pane'>
					<h3>Navigation</h3>
					<button type='button' onClick={() => void loadDirectory('/')}>
						This PC
					</button>
					<button type='button' onClick={() => void loadDirectory(currentPath)}>
						Current Folder
					</button>
					<button type='button' onClick={() => void loadDirectory(parentPath(currentPath))}>
						Parent Folder
					</button>
					{selectedEntry && (
						<>
							<h4>Selected</h4>
							<p>{selectedEntry.name}</p>
							<p>{selectedEntry.kind === 'directory' ? 'Folder' : 'File'}</p>
						</>
					)}
				</aside>

				<section className='files-content-pane'>
					<div className='files-list'>
						{loading && <p>Loading...</p>}
						{error && <p className='error'>{error}</p>}
						{status && <p>{status}</p>}
						<table className='files-table'>
							<thead>
								<tr>
									<th>
										<button type='button' onClick={() => handleSort('name')}>
											Name
										</button>
									</th>
									<th>
										<button type='button' onClick={() => handleSort('modifiedAt')}>
											Date Modified
										</button>
									</th>
									<th>
										<button type='button' onClick={() => handleSort('kind')}>
											Type
										</button>
									</th>
									<th>
										<button type='button' onClick={() => handleSort('size')}>
											Size
										</button>
									</th>
								</tr>
							</thead>
							<tbody>
								{sortedEntries.map((entry) => {
									const isSelected = selectedPath === entry.path;
									return (
										<tr
											key={entry.path}
											className={isSelected ? 'is-selected' : ''}
												onClick={() => {
													if (entry.kind === 'directory') {
														setSelectedPath(entry.path);
														setSelectedFilePath(null);
														setFileContent('');
														setImagePreviewDataUrl(null);
														return;
													}

													void openEntryFile(entry.path);
												}}
											onDoubleClick={() => {
												if (entry.kind === 'directory') {
													void loadDirectory(entry.path);
													return;
												}
												if (onOpenWithDefault) {
													handleOpenWithDefault(entry.path);
													return;
												}
												void openEntryFile(entry.path);
											}}
										>
											<td>{entry.kind === 'directory' ? `📁 ${entry.name}` : `📄 ${entry.name}`}</td>
											<td>{formatModified(entry.modifiedAt)}</td>
											<td>{entry.kind === 'directory' ? 'File folder' : 'File'}</td>
											<td>{entry.kind === 'directory' ? '--' : formatSize(entry.size)}</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				</section>

				<div className='files-editor'>
					<p>
						{selectedEntry
							? `Selected: ${selectedEntry.path}`
							: 'Select an item to view details or edit text files'}
					</p>
					{selectedEntry?.kind === 'file' && isImagePath(selectedEntry.path) && onOpenInImageEditor && (
						<button type='button' onClick={() => handleOpenInImageEditor(selectedEntry.path)}>
							Open In Image Editor
						</button>
					)}
					{selectedEntry?.kind === 'file' && !isImagePath(selectedEntry.path) && onOpenInEditor && (
						<button type='button' onClick={() => handleOpenInEditor(selectedEntry.path)}>
							Open In Editor App
						</button>
					)}
					{selectedEntry?.kind === 'file' && onOpenWithDefault && (
						<button type='button' onClick={() => handleOpenWithDefault(selectedEntry.path)}>
							Open Default App
						</button>
					)}
					{selectedEntry?.kind === 'file' && onOpenWithApp && openWithApps.length > 0 && (
						<div className='files-open-with-row'>
							<select
								value={openWithAppId}
								onChange={(event) => {
									setOpenWithAppId(event.currentTarget.value);
								}}
							>
								{openWithApps.map((app) => (
									<option key={`open-with-${app.id}`} value={app.id}>
										{app.name}
									</option>
								))}
							</select>
							<button
								type='button'
								disabled={!openWithAppId}
								onClick={() => {
									if (!selectedEntry || selectedEntry.kind !== 'file' || !openWithAppId) {
										return;
									}
									handleOpenWithApp(selectedEntry.path, openWithAppId);
								}}
							>
								Open With
							</button>
						</div>
					)}
					{selectedFilePath && selectedFileIsImage && imagePreviewDataUrl ? (
						<div className='files-image-preview'>
							<img src={imagePreviewDataUrl} alt={selectedFilePath} />
						</div>
					) : null}
					<textarea
						value={fileContent}
						onChange={(event) => setFileContent(event.target.value)}
						disabled={!selectedFilePath || selectedFileIsImage}
						placeholder={
							selectedFileIsImage
								? 'Binary image selected. Open in Image Editor.'
								: 'Select a text file and load preview.'
						}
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
