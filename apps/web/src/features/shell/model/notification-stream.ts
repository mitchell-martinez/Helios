export type AppNotificationLevel = 'info' | 'error';

export type AppNotificationEvent = {
	message: string;
	level?: AppNotificationLevel;
	sourceAppId?: string;
	sourceAppName?: string;
};

const APP_NOTIFICATION_EVENT = 'helios:app-notification';

function normalizeNotificationInput(input: AppNotificationEvent | string): AppNotificationEvent {
	if (typeof input === 'string') {
		return { message: input };
	}
	return input;
}

export function publishAppNotification(input: AppNotificationEvent | string): void {
	if (typeof window === 'undefined') {
		return;
	}

	const detail = normalizeNotificationInput(input);
	window.dispatchEvent(new CustomEvent<AppNotificationEvent>(APP_NOTIFICATION_EVENT, { detail }));
}

export function subscribeAppNotifications(
	handler: (notification: AppNotificationEvent) => void,
): () => void {
	if (typeof window === 'undefined') {
		return () => {};
	}

	const listener = (event: Event): void => {
		const detail = (event as CustomEvent<AppNotificationEvent>).detail;
		if (!detail || typeof detail.message !== 'string' || !detail.message.trim()) {
			return;
		}
		handler(detail);
	};

	window.addEventListener(APP_NOTIFICATION_EVENT, listener as EventListener);

	return () => {
		window.removeEventListener(APP_NOTIFICATION_EVENT, listener as EventListener);
	};
}

declare global {
	interface Window {
		heliosNotify?: (notification: AppNotificationEvent | string) => void;
	}
}

export function installGlobalNotificationApi(): () => void {
	if (typeof window === 'undefined') {
		return () => {};
	}

	const previous = window.heliosNotify;
	window.heliosNotify = (notification: AppNotificationEvent | string) => {
		publishAppNotification(notification);
	};

	return () => {
		if (previous) {
			window.heliosNotify = previous;
			return;
		}

		delete window.heliosNotify;
	};
}
