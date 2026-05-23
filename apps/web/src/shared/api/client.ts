const DEFAULT_BASE_URL = 'http://localhost:4000';

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? DEFAULT_BASE_URL;

export class ApiError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(`${API_BASE_URL}${path}`, {
		credentials: 'include',
		headers: {
			'content-type': 'application/json',
			...(init?.headers ?? {}),
		},
		...init,
	});

	if (!response.ok) {
		const errorPayload =
			(await response.text()) || `API request failed: ${response.status}`;
		throw new ApiError(response.status, errorPayload);
	}

	if (response.status === 204) {
		return undefined as T;
	}

	return response.json() as Promise<T>;
}

export async function apiGet<T>(path: string): Promise<T> {
	return apiRequest<T>(path, { method: 'GET' });
}

export async function apiPost<TResponse, TPayload = unknown>(
	path: string,
	payload: TPayload,
): Promise<TResponse> {
	return apiRequest<TResponse>(path, {
		method: 'POST',
		body: JSON.stringify(payload),
	});
}

export async function apiPut<TResponse, TPayload = unknown>(
	path: string,
	payload: TPayload,
): Promise<TResponse> {
	return apiRequest<TResponse>(path, {
		method: 'PUT',
		body: JSON.stringify(payload),
	});
}

export async function apiPatch<TResponse, TPayload = unknown>(
	path: string,
	payload: TPayload,
): Promise<TResponse> {
	return apiRequest<TResponse>(path, {
		method: 'PATCH',
		body: JSON.stringify(payload),
	});
}

export async function apiDelete<TResponse>(path: string): Promise<TResponse> {
	return apiRequest<TResponse>(path, {
		method: 'DELETE',
	});
}
