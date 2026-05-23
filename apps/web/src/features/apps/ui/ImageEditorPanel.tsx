import { ChangeEvent, PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { apiGet, apiPut } from '../../../shared/api/client';

const DEFAULT_CANVAS_WIDTH = 960;
const DEFAULT_CANVAS_HEIGHT = 600;
const HISTORY_LIMIT = 40;

type Point = {
	x: number;
	y: number;
};

type BlobContentResponse = {
	path: string;
	contentBase64: string;
	mimeType: string;
	sizeBytes: number;
};

type ImageEditorOpenRequest = {
	path: string;
	token: number;
};

type ImageEditorPanelProps = {
	openRequest?: ImageEditorOpenRequest | null;
};

function resolveCanvasPoint(
	event: PointerEvent<HTMLCanvasElement>,
	canvas: HTMLCanvasElement,
): Point {
	const bounds = canvas.getBoundingClientRect();
	const scaleX = canvas.width / bounds.width;
	const scaleY = canvas.height / bounds.height;

	return {
		x: (event.clientX - bounds.left) * scaleX,
		y: (event.clientY - bounds.top) * scaleY,
	};
}

export function ImageEditorPanel({ openRequest = null }: ImageEditorPanelProps): JSX.Element {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const isDrawingRef = useRef<boolean>(false);
	const lastPointRef = useRef<Point | null>(null);

	const [brushColor, setBrushColor] = useState<string>('#ff6b6b');
	const [brushSize, setBrushSize] = useState<number>(6);
	const [history, setHistory] = useState<ImageData[]>([]);
	const [imageName, setImageName] = useState<string>('Untitled Canvas');
	const [currentFilePath, setCurrentFilePath] = useState<string | null>(null);
	const [lastOpenRequestToken, setLastOpenRequestToken] = useState<number | null>(
		null,
	);
	const [status, setStatus] = useState<string>('');
	const [error, setError] = useState<string | null>(null);

	const canUndo = useMemo(() => history.length > 1, [history]);
	const canReset = useMemo(() => history.length > 0, [history]);

	function captureSnapshot(): ImageData | null {
		const canvas = canvasRef.current;
		if (!canvas) {
			return null;
		}

		const context = canvas.getContext('2d');
		if (!context) {
			return null;
		}

		return context.getImageData(0, 0, canvas.width, canvas.height);
	}

	function restoreSnapshot(snapshot: ImageData): void {
		const canvas = canvasRef.current;
		if (!canvas) {
			return;
		}

		const context = canvas.getContext('2d');
		if (!context) {
			return;
		}

		context.putImageData(snapshot, 0, 0);
	}

	function pushSnapshot(): void {
		const snapshot = captureSnapshot();
		if (!snapshot) {
			return;
		}

		setHistory((previous) => {
			const next = [...previous, snapshot];
			if (next.length <= HISTORY_LIMIT) {
				return next;
			}

			return next.slice(next.length - HISTORY_LIMIT);
		});
	}

	function initializeBlankCanvas(announce: boolean): void {
		const canvas = canvasRef.current;
		if (!canvas) {
			return;
		}

		const context = canvas.getContext('2d');
		if (!context) {
			return;
		}

		canvas.width = DEFAULT_CANVAS_WIDTH;
		canvas.height = DEFAULT_CANVAS_HEIGHT;
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, canvas.width, canvas.height);

		const snapshot = context.getImageData(0, 0, canvas.width, canvas.height);
		setHistory([snapshot]);
		setImageName('Untitled Canvas');
		setCurrentFilePath(null);
		setError(null);
		if (announce) {
			setStatus('Started a new blank canvas.');
		}
	}

	async function loadImageIntoCanvas(input: {
		source: string;
		displayName: string;
		filePath: string | null;
	}): Promise<void> {
		const canvas = canvasRef.current;
		if (!canvas) {
			throw new Error('Canvas is not ready yet');
		}

		const context = canvas.getContext('2d');
		if (!context) {
			throw new Error('Canvas context is not available');
		}

		const image = new Image();
		await new Promise<void>((resolve, reject) => {
			image.onload = () => resolve();
			image.onerror = () => reject(new Error('Unable to decode image data'));
			image.src = input.source;
		});

		const maxEdge = 1600;
		const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
		const width = Math.max(1, Math.round(image.width * scale));
		const height = Math.max(1, Math.round(image.height * scale));

		canvas.width = width;
		canvas.height = height;
		context.clearRect(0, 0, width, height);
		context.drawImage(image, 0, 0, width, height);

		const snapshot = context.getImageData(0, 0, width, height);
		setHistory([snapshot]);
		setImageName(input.displayName);
		setCurrentFilePath(input.filePath);
		setStatus(`Loaded ${input.displayName} (${width}x${height})`);
		setError(null);
	}

	useEffect(() => {
		initializeBlankCanvas(false);
	}, []);

	async function handleOpenImage(event: ChangeEvent<HTMLInputElement>): Promise<void> {
		const file = event.target.files?.[0];
		if (!file) {
			return;
		}

		if (!file.type.startsWith('image/')) {
			setError('Please select an image file.');
			event.target.value = '';
			return;
		}

		const objectUrl = URL.createObjectURL(file);

		try {
			await loadImageIntoCanvas({
				source: objectUrl,
				displayName: file.name,
				filePath: null,
			});
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not open this image',
			);
		} finally {
			URL.revokeObjectURL(objectUrl);
			event.target.value = '';
		}
	}

	useEffect(() => {
		if (!openRequest || openRequest.token === lastOpenRequestToken) {
			return;
		}

		setLastOpenRequestToken(openRequest.token);
		void (async () => {
			if (
				history.length > 1 &&
				!window.confirm('Discard unsaved canvas edits and open another image?')
			) {
				return;
			}

			setStatus(`Opening ${openRequest.path} from Files...`);
			setError(null);

			try {
				const content = await apiGet<BlobContentResponse>(
					`/api/files/blob?path=${encodeURIComponent(openRequest.path)}`,
				);
				const filename = content.path.split('/').filter(Boolean).pop() ?? content.path;
				const dataUrl = `data:${content.mimeType};base64,${content.contentBase64}`;
				await loadImageIntoCanvas({
					source: dataUrl,
					displayName: filename,
					filePath: content.path,
				});
			} catch (requestError) {
				setError(
					requestError instanceof Error
						? requestError.message
						: 'Could not open image from Files',
				);
			}
		})();
	}, [openRequest, lastOpenRequestToken, history.length]);

	function handlePointerDown(event: PointerEvent<HTMLCanvasElement>): void {
		if (event.button !== 0) {
			return;
		}

		const canvas = canvasRef.current;
		if (!canvas) {
			return;
		}

		const context = canvas.getContext('2d');
		if (!context) {
			return;
		}

		event.preventDefault();
		const point = resolveCanvasPoint(event, canvas);

		isDrawingRef.current = true;
		lastPointRef.current = point;

		context.beginPath();
		context.moveTo(point.x, point.y);
		context.lineCap = 'round';
		context.lineJoin = 'round';
		context.strokeStyle = brushColor;
		context.lineWidth = brushSize;
	}

	function handlePointerMove(event: PointerEvent<HTMLCanvasElement>): void {
		if (!isDrawingRef.current) {
			return;
		}

		const canvas = canvasRef.current;
		if (!canvas || !lastPointRef.current) {
			return;
		}

		const context = canvas.getContext('2d');
		if (!context) {
			return;
		}

		event.preventDefault();
		const point = resolveCanvasPoint(event, canvas);
		const previousPoint = lastPointRef.current;

		context.beginPath();
		context.moveTo(previousPoint.x, previousPoint.y);
		context.lineTo(point.x, point.y);
		context.lineCap = 'round';
		context.lineJoin = 'round';
		context.strokeStyle = brushColor;
		context.lineWidth = brushSize;
		context.stroke();

		lastPointRef.current = point;
	}

	function stopDrawing(): void {
		if (!isDrawingRef.current) {
			return;
		}

		isDrawingRef.current = false;
		lastPointRef.current = null;
		pushSnapshot();
	}

	function handleUndo(): void {
		setHistory((previous) => {
			if (previous.length <= 1) {
				return previous;
			}

			const next = previous.slice(0, -1);
			const snapshot = next[next.length - 1];
			if (snapshot) {
				restoreSnapshot(snapshot);
			}

			return next;
		});
	}

	function handleReset(): void {
		if (history.length === 0) {
			return;
		}

		const initialSnapshot = history[0];
		if (!initialSnapshot) {
			return;
		}

		restoreSnapshot(initialSnapshot);
		setHistory([initialSnapshot]);
		setStatus('Canvas reset to its original state.');
	}

	function handleDownload(): void {
		const canvas = canvasRef.current;
		if (!canvas) {
			return;
		}

		const filenameBase = imageName.replace(/\.[^.]+$/, '').trim() || 'helios-image';
		const anchor = document.createElement('a');
		anchor.download = `${filenameBase}-edited.png`;
		anchor.href = canvas.toDataURL('image/png');
		anchor.click();
		setStatus(`Exported ${anchor.download}`);
	}

	async function handleSaveToFiles(): Promise<void> {
		const canvas = canvasRef.current;
		if (!canvas) {
			setError('Canvas is not ready');
			return;
		}

		let targetPath = currentFilePath;
		if (!targetPath) {
			const suggestedName = imageName.replace(/\.[^.]+$/, '') || 'image';
			const requestedPath = window.prompt(
				'Save path in your sandbox (for example /images/screenshot.png)',
				`/images/${suggestedName}.png`,
			);
			if (!requestedPath) {
				return;
			}

			targetPath = requestedPath.startsWith('/')
				? requestedPath
				: `/${requestedPath}`;
		}

		const dataUrl = canvas.toDataURL('image/png');
		const markerIndex = dataUrl.indexOf(',');
		if (markerIndex < 0) {
			setError('Could not serialize image for saving');
			return;
		}

		const contentBase64 = dataUrl.slice(markerIndex + 1);

		try {
			const saved = await apiPut<
				{ path: string; sizeBytes: number },
				{ path: string; contentBase64: string }
			>('/api/files/blob', {
				path: targetPath,
				contentBase64,
			});

			setCurrentFilePath(saved.path);
			setImageName(saved.path.split('/').filter(Boolean).pop() ?? saved.path);
			setStatus(`Saved ${saved.path} (${saved.sizeBytes} bytes)`);
			setError(null);
		} catch (requestError) {
			setError(
				requestError instanceof Error
					? requestError.message
					: 'Could not save image into Files',
			);
		}
	}

	return (
		<div className='image-editor-panel'>
			<header className='image-editor-toolbar'>
				<div className='image-editor-actions'>
					<label className='image-editor-upload'>
						<input type='file' accept='image/*' onChange={(event) => void handleOpenImage(event)} />
						Open Image
					</label>
					<button type='button' onClick={() => initializeBlankCanvas(true)}>
						New Blank
					</button>
					<button type='button' onClick={handleUndo} disabled={!canUndo}>
						Undo
					</button>
					<button type='button' onClick={handleReset} disabled={!canReset}>
						Reset
					</button>
					<button type='button' onClick={handleDownload} disabled={!canReset}>
						Export PNG
					</button>
					<button type='button' onClick={() => void handleSaveToFiles()} disabled={!canReset}>
						Save To Files
					</button>
				</div>
				<div className='image-editor-brush'>
					<label>
						Color
						<input
							type='color'
							value={brushColor}
							onChange={(event) => setBrushColor(event.target.value)}
						/>
					</label>
					<label>
						Brush
						<input
							type='range'
							min={1}
							max={28}
							value={brushSize}
							onChange={(event) => {
								setBrushSize(Number(event.target.value));
							}}
						/>
						<span>{brushSize}px</span>
					</label>
				</div>
			</header>

			<div className='image-editor-meta'>
				<strong>{imageName}</strong>
				{currentFilePath && <span>Path: {currentFilePath}</span>}
				{status && <span>{status}</span>}
				{error && <span className='error'>{error}</span>}
			</div>

			<div className='image-editor-canvas-wrapper'>
				<canvas
					ref={canvasRef}
					onPointerDown={handlePointerDown}
					onPointerMove={handlePointerMove}
					onPointerUp={stopDrawing}
					onPointerLeave={stopDrawing}
					onPointerCancel={stopDrawing}
				/>
			</div>
		</div>
	);
}
