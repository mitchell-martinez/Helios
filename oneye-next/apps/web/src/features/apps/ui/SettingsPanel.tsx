import { DesignTokens } from '@oneye/contracts';

type SettingsPanelProps = {
	currentTheme?: DesignTokens;
};

export function SettingsPanel({ currentTheme }: SettingsPanelProps): JSX.Element {
	return (
		<div
			style={{
				padding: '1rem',
				height: '100%',
				display: 'grid',
				gridTemplateRows: 'auto 1fr',
				gap: '1rem',
				overflow: 'auto',
			}}
		>
			<h2 style={{ margin: 0 }}>Preferences</h2>
			<div style={{ display: 'grid', gap: '1rem' }}>
				<div
					style={{
						padding: '1rem',
						background: 'rgba(21, 26, 34, 0.62)',
						borderRadius: '12px',
						border: '1px solid rgba(255, 255, 255, 0.12)',
					}}
				>
					<h3 style={{ margin: '0 0 0.5rem 0' }}>Device</h3>
					<p style={{ margin: 0, fontSize: '0.9rem', color: '#c8d2df' }}>
						Core preferences and device controls live here.
					</p>
				</div>

				<div
					style={{
						padding: '1rem',
						background: 'rgba(21, 26, 34, 0.62)',
						borderRadius: '12px',
						border: '1px solid rgba(255, 255, 255, 0.12)',
					}}
				>
					<h3 style={{ margin: '0 0 0.5rem 0' }}>Appearance</h3>
					<p style={{ margin: 0, fontSize: '0.9rem', color: '#c8d2df' }}>
						Current style:
						{currentTheme ? (
							<code
								style={{
									display: 'block',
									marginTop: '0.5rem',
									padding: '0.5rem',
									background: 'rgba(7, 10, 15, 0.58)',
									color: '#ecf2fa',
									borderRadius: '8px',
									fontSize: '0.8rem',
									overflow: 'auto',
								}}
							>
								Accent: {currentTheme.colors?.accent?.base || 'default'}
							</code>
						) : (
							' (loading style...)'
						)}
					</p>
				</div>

				<div
					style={{
						padding: '1rem',
						background: 'rgba(21, 26, 34, 0.62)',
						borderRadius: '12px',
						border: '1px solid rgba(255, 255, 255, 0.12)',
					}}
				>
					<h3 style={{ margin: '0 0 0.5rem 0' }}>About</h3>
					<p style={{ margin: 0, fontSize: '0.9rem', color: '#c8d2df' }}>
						OneEye Platform v0.1.0<br />
						A modern workspace designed for focused everyday tasks.
					</p>
				</div>
			</div>
		</div>
	);
}
