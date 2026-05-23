import { AppCapability, DiscoverableApp, discoverableAppSchema } from '@helios/contracts';
import { buildDiscoverableApps, listRegisteredApps } from './app-registry';
import { getPlatformStore } from './platform-store';

export type AppCenterCatalogItem = DiscoverableApp & {
	installed: boolean;
};

export class AppCenterServiceError extends Error {
	readonly statusCode: number;

	constructor(statusCode: number, message: string) {
		super(message);
		this.statusCode = statusCode;
	}
}

async function resolveInstalledAppIds(
	userId: string,
	availableAppIds: string[],
): Promise<Set<string>> {
	const store = await getPlatformStore();
	const installed = await store.listInstalledAppIdsForUser(userId, availableAppIds);
	return new Set(installed);
}

export async function listAppCenterCatalog(input: {
	userId: string;
	grantedCapabilities: Set<AppCapability>;
}): Promise<AppCenterCatalogItem[]> {
	const apps = await listRegisteredApps();
	const discoverable = buildDiscoverableApps(apps, input.grantedCapabilities);
	const installedSet = await resolveInstalledAppIds(
		input.userId,
		discoverable.map((app) => app.id),
	);

	return discoverable.map((app) => ({
		...discoverableAppSchema.parse(app),
		installed: installedSet.has(app.id),
	}));
}

export async function listInstalledAppsForUser(input: {
	userId: string;
	grantedCapabilities: Set<AppCapability>;
}): Promise<DiscoverableApp[]> {
	const catalog = await listAppCenterCatalog(input);
	return catalog.filter((app) => app.installed);
}

export async function setAppInstallationForUser(input: {
	userId: string;
	appId: string;
	installed: boolean;
	requestId: string;
}): Promise<{ appId: string; installed: boolean }> {
	const apps = await listRegisteredApps();
	const app = apps.find((entry) => entry.id === input.appId);
	if (!app) {
		throw new AppCenterServiceError(404, 'App not found');
	}

	const store = await getPlatformStore();
	await store.setAppInstalledForUser({
		userId: input.userId,
		appId: input.appId,
		installed: input.installed,
	});

	await store.appendAudit({
		action: input.installed ? 'app-center.install' : 'app-center.uninstall',
		status: 'success',
		actorUserId: input.userId,
		requestId: input.requestId,
		metadata: {
			appId: input.appId,
		},
	});

	return {
		appId: input.appId,
		installed: input.installed,
	};
}
