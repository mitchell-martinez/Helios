import { DesignTokens } from '@oneye/contracts';
import { getPlatformStore } from './platform-store';

export async function readActiveTheme(): Promise<{
	tokens: DesignTokens;
	updatedAt: string;
	updatedBy: string | null;
}> {
	const store = await getPlatformStore();
	return store.getActiveTheme();
}

export async function updateActiveTheme(input: {
	actorUserId: string;
	requestId: string;
	tokens: DesignTokens;
}): Promise<{
	tokens: DesignTokens;
	updatedAt: string;
	updatedBy: string | null;
}> {
	const store = await getPlatformStore();
	await store.setActiveTheme(input.actorUserId, input.tokens);
	await store.appendAudit({
		action: 'theme.update',
		status: 'success',
		actorUserId: input.actorUserId,
		requestId: input.requestId,
		metadata: { themeId: input.tokens.themeId },
	});

	return store.getActiveTheme();
}
