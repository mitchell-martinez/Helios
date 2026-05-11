import { z } from 'zod';
import { appManifestSchema, capabilitySchema } from './plugin-manifest';

export const discoverableAppSchema = appManifestSchema.extend({
	canLaunch: z.boolean(),
	missingCapabilities: z.array(capabilitySchema),
});

export type DiscoverableApp = z.infer<typeof discoverableAppSchema>;
