import { z } from 'zod';

const colorScaleSchema = z.object({
	base: z.string(),
	muted: z.string(),
	subtle: z.string(),
	contrast: z.string().optional(),
});

export const designTokenSchema = z.object({
	schemaVersion: z.literal('1.0.0'),
	themeId: z.string().regex(/^[a-z0-9-]+$/),
	extendsTheme: z.string().optional(),
	colors: z.object({
		surface: colorScaleSchema,
		text: colorScaleSchema,
		accent: colorScaleSchema,
		danger: colorScaleSchema,
		success: colorScaleSchema,
		warning: colorScaleSchema.optional(),
		info: colorScaleSchema.optional(),
		disabled: colorScaleSchema.optional(),
		focus: z.object({
			base: z.string(),
			ring: z.string(),
		}).optional(),
	}),
	typography: z.object({
		fontFamilySans: z.string(),
		fontFamilyMono: z.string(),
		scaleBase: z.number().positive(),
		fontWeightLight: z.number().optional(),
		fontWeightRegular: z.number().optional(),
		fontWeightMedium: z.number().optional(),
		fontWeightSemibold: z.number().optional(),
		fontWeightBold: z.number().optional(),
		lineHeightTight: z.number().optional(),
		lineHeightNormal: z.number().optional(),
		lineHeightLoose: z.number().optional(),
		letterSpacingTight: z.string().optional(),
		letterSpacingNormal: z.string().optional(),
		letterSpacingWide: z.string().optional(),
	}),
	spacing: z.object({
		unit: z.number().positive(),
		xs: z.string().optional(),
		sm: z.string().optional(),
		md: z.string().optional(),
		lg: z.string().optional(),
		xl: z.string().optional(),
		xxl: z.string().optional(),
		xxxl: z.string().optional(),
		radiusXs: z.string().optional(),
		radiusSm: z.string().optional(),
		radiusMd: z.string().optional(),
		radiusLg: z.string().optional(),
		radiusXl: z.string().optional(),
		radiusFull: z.string().optional(),
	}),
	shadow: z.object({
		none: z.string().optional(),
		xs: z.string().optional(),
		sm: z.string().optional(),
		md: z.string().optional(),
		lg: z.string().optional(),
		xl: z.string().optional(),
		inner: z.string().optional(),
		focus: z.string().optional(),
	}).optional(),
	border: z.object({
		widthThin: z.string().optional(),
		widthRegular: z.string().optional(),
		widthThick: z.string().optional(),
		colorDefault: z.string().optional(),
		colorMuted: z.string().optional(),
		colorFocus: z.string().optional(),
	}).optional(),
	motion: z.object({
		durationFast: z.string(),
		durationNormal: z.string(),
		durationSlow: z.string(),
		durationVSlow: z.string().optional(),
		easingStandard: z.string(),
		easingIn: z.string().optional(),
		easingOut: z.string().optional(),
		easingInOut: z.string().optional(),
	}),
	appExtensions: z
		.record(z.string(), z.record(z.string(), z.string()))
		.default({}),
});

export type DesignTokens = z.infer<typeof designTokenSchema>;
