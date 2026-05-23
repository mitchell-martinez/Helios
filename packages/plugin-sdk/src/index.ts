import { AppCapability, AppManifest, appManifestSchema } from '@helios/contracts';

export type AppLifecycleEvent =
	| 'install'
	| 'launch'
	| 'suspend'
	| 'resume'
	| 'close';

export interface AppContext {
	appId: string;
	userId: string;
	publish: (topic: string, payload: unknown) => void;
	subscribe: (topic: string, handler: (payload: unknown) => void) => () => void;
}

export type AppLifecycleHandler = (ctx: AppContext) => Promise<void> | void;

export interface AppModule {
	manifest: AppManifest;
	lifecycle?: Partial<Record<AppLifecycleEvent, AppLifecycleHandler>>;
}

export function defineAppModule(module: AppModule): AppModule {
	appManifestSchema.parse(module.manifest);
	return module;
}

export class InMemoryEventBus {
	private listeners = new Map<string, Set<(payload: unknown) => void>>();

	publish(topic: string, payload: unknown): void {
		this.listeners.get(topic)?.forEach((listener) => listener(payload));
	}

	subscribe(topic: string, handler: (payload: unknown) => void): () => void {
		const current =
			this.listeners.get(topic) ?? new Set<(payload: unknown) => void>();
		current.add(handler);
		this.listeners.set(topic, current);

		return () => {
			current.delete(handler);
			if (current.size === 0) {
				this.listeners.delete(topic);
			}
		};
	}
}

export type PluginTemplateOptions = {
	appId: string;
	name: string;
	category: AppManifest['category'];
	capabilities?: AppCapability[];
	version?: string;
	componentName?: string;
};

export type PluginTemplateOutput = {
	manifest: AppManifest;
	files: {
		manifestJson: string;
		moduleTs: string;
		panelTsx: string;
		readmeMd: string;
	};
};

function toPascalCase(value: string): string {
	return value
		.split(/[^a-zA-Z0-9]+/)
		.filter(Boolean)
		.map((segment) =>
			segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase(),
		)
		.join('');
}

export function createPluginTemplate(
	options: PluginTemplateOptions,
): PluginTemplateOutput {
	const componentName =
		options.componentName ?? `${toPascalCase(options.appId)}Panel`;

	const manifest: AppManifest = appManifestSchema.parse({
		schemaVersion: '1.0.0',
		id: options.appId,
		name: options.name,
		version: options.version ?? '0.1.0',
		entry: componentName,
		category: options.category,
		capabilities: options.capabilities ?? [],
		ui: {
			showInLauncher: true,
			showInTaskbar: true,
			defaultWindow: {
				width: 840,
				height: 520,
				minWidth: 420,
				minHeight: 280,
			},
		},
	});

	const moduleTs = `import { defineAppModule } from '@helios/plugin-sdk';\n\nimport manifest from '../manifest.json';\n\nexport default defineAppModule({\n\tmanifest,\n\tlifecycle: {\n\t\tlaunch: async () => {\n\t\t\t// Add startup logic when your app launches.\n\t\t},\n\t},\n});\n`;

	const panelTsx = `export function ${componentName}(): JSX.Element {\n\treturn (\n\t\t<div style={{ padding: '1rem', height: '100%' }}>\n\t\t\t<h2 style={{ marginTop: 0 }}>${options.name}</h2>\n\t\t\t<p>Your Helios app is ready. Start building features here.</p>\n\t\t</div>\n\t);\n}\n`;

	const readmeMd = `# ${options.name}\n\nGenerated with @helios/plugin-sdk template utilities.\n\n## Files\n\n- manifest.json\n- src/index.ts\n- src/${componentName}.tsx\n\n## Next Steps\n\n1. Add your app UI and domain logic.\n2. Keep required capabilities minimal in manifest.json.\n3. Test app launch with Helios auth roles.\n`;

	return {
		manifest,
		files: {
			manifestJson: `${JSON.stringify(manifest, null, 2)}\n`,
			moduleTs,
			panelTsx,
			readmeMd,
		},
	};
}
