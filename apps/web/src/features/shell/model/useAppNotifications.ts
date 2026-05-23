import { useCallback } from 'react';
import {
	publishAppNotification,
	type AppNotificationEvent,
	type AppNotificationLevel,
} from './notification-stream';

type NotifyInput = {
	message: string;
	level?: AppNotificationLevel;
};

export function useAppNotifications(source: {
	appId: string;
	appName?: string;
}): {
	notify: (notification: NotifyInput | string) => void;
} {
	const notify = useCallback(
		(notification: NotifyInput | string) => {
			const base: AppNotificationEvent = {
				sourceAppId: source.appId,
				message: typeof notification === 'string' ? notification : notification.message,
			};

			if (source.appName) {
				base.sourceAppName = source.appName;
			}

			if (typeof notification !== 'string' && notification.level) {
				base.level = notification.level;
			}
			publishAppNotification(base);
		},
		[source.appId, source.appName],
	);

	return { notify };
}
