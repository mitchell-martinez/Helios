import { AppManifest, appManifestSchema } from '@oneye/contracts';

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
