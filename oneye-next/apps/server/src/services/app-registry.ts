import { access, readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import {
	AppCapability,
	AppManifest,
	DiscoverableApp,
	appManifestSchema,
	discoverableAppSchema,
} from '@oneye/contracts';

const MANIFEST_FILENAME = 'manifest.json';

async function resolvePluginRoot(): Promise<string> {
	const candidates = [
		resolve(process.cwd(), 'plugins'),
		resolve(process.cwd(), '../plugins'),
		resolve(process.cwd(), '../../plugins'),
	];

	for (const candidate of candidates) {
		try {
			await access(candidate);
			return candidate;
		} catch {
			// Try the next candidate path.
		}
	}

	throw new Error(
		'Plugin root was not found. Expected a plugins directory in the workspace.',
	);
}

async function collectManifestPaths(directoryPath: string): Promise<string[]> {
	const entries = await readdir(directoryPath, { withFileTypes: true });
	const collected: string[] = [];

	for (const entry of entries) {
		const currentPath = join(directoryPath, entry.name);
		if (entry.isDirectory()) {
			const nested = await collectManifestPaths(currentPath);
			collected.push(...nested);
			continue;
		}

		if (entry.isFile() && entry.name === MANIFEST_FILENAME) {
			collected.push(currentPath);
		}
	}

	return collected;
}

export async function listRegisteredApps(): Promise<AppManifest[]> {
	const pluginRoot = await resolvePluginRoot();
	const manifestPaths = await collectManifestPaths(pluginRoot);

	const parsedApps = await Promise.all(
		manifestPaths.map(async (manifestPath) => {
			const rawManifest = await readFile(manifestPath, 'utf8');
			return appManifestSchema.parse(JSON.parse(rawManifest));
		}),
	);

	return parsedApps.sort((left, right) => left.name.localeCompare(right.name));
}

export function buildDiscoverableApps(
	apps: AppManifest[],
	grantedCapabilities: Set<AppCapability>,
): DiscoverableApp[] {
	return apps.map((app) => {
		const missingCapabilities = app.capabilities.filter(
			(capability) => !grantedCapabilities.has(capability),
		);

		return discoverableAppSchema.parse({
			...app,
			canLaunch: missingCapabilities.length === 0,
			missingCapabilities,
		});
	});
}
