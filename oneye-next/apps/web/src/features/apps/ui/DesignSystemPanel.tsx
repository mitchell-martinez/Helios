import { DesignSystemGuide } from '../../design-system/DesignSystemGuide';

export function DesignSystemPanel(): JSX.Element {
	return (
		<div style={{
			width: '100%',
			height: '100%',
			overflowY: 'auto',
			fontFamily: 'var(--font-sans)',
			color: 'var(--color-text)',
			background: 'var(--color-surface)',
		}}>
			<DesignSystemGuide />
		</div>
	);
}
