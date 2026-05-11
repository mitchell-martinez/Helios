import { useState } from 'react';

export function CalculatorPanel(): JSX.Element {
	const [display, setDisplay] = useState('0');
	const [previousValue, setPreviousValue] = useState<number | null>(null);
	const [operation, setOperation] = useState<string | null>(null);
	const [waitingForNewValue, setWaitingForNewValue] = useState(false);

	function handleNumber(num: string): void {
		if (waitingForNewValue) {
			setDisplay(num);
			setWaitingForNewValue(false);
		} else {
			setDisplay(display === '0' ? num : display + num);
		}
	}

	function handleOperation(op: string): void {
		const currentValue = parseFloat(display);

		if (previousValue === null) {
			setPreviousValue(currentValue);
		} else if (operation) {
			const result = compute(previousValue, currentValue, operation);
			setDisplay(String(result));
			setPreviousValue(result);
		}

		setOperation(op);
		setWaitingForNewValue(true);
	}

	function handleEquals(): void {
		const currentValue = parseFloat(display);

		if (previousValue !== null && operation) {
			const result = compute(previousValue, currentValue, operation);
			setDisplay(String(result));
			setPreviousValue(null);
			setOperation(null);
			setWaitingForNewValue(true);
		}
	}

	function handleClear(): void {
		setDisplay('0');
		setPreviousValue(null);
		setOperation(null);
		setWaitingForNewValue(false);
	}

	function compute(left: number, right: number, op: string): number {
		switch (op) {
			case '+':
				return left + right;
			case '-':
				return left - right;
			case '×':
				return left * right;
			case '÷':
				return left / right;
			default:
				return right;
		}
	}

	const buttonStyle: React.CSSProperties = {
		padding: '1rem',
		fontSize: '1rem',
		border: '1px solid rgba(255, 255, 255, 0.14)',
		borderRadius: '10px',
		cursor: 'pointer',
		backgroundColor: 'rgba(255, 255, 255, 0.08)',
		color: 'var(--color-text)',
		transition: 'background 120ms',
	};

	return (
		<div
			style={{
				padding: '1rem',
				display: 'grid',
				gridTemplateRows: 'auto 1fr',
				gap: '1rem',
				height: '100%',
				background: 'rgba(19, 24, 31, 0.45)',
			}}
		>
			<div
				style={{
					display: 'grid',
					gridTemplateRows: 'auto 1fr',
					gap: '0.5rem',
				}}
			>
				<h3 style={{ margin: 0 }}>Quick Calculator</h3>
				<input
					type='text'
					value={display}
					readOnly
					style={{
						fontSize: '1.5rem',
						padding: '0.5rem',
						textAlign: 'right',
						border: '1px solid rgba(255, 255, 255, 0.16)',
						borderRadius: '10px',
						background: 'rgba(8, 12, 16, 0.78)',
						color: 'var(--color-text)',
						fontFamily: 'monospace',
					}}
				/>
			</div>

			<div
				style={{
					display: 'grid',
					gridTemplateColumns: 'repeat(4, 1fr)',
					gap: '0.5rem',
				}}
			>
				<button
					onClick={handleClear}
					style={{
						...buttonStyle,
						gridColumn: '1 / 3',
						backgroundColor: 'rgba(185, 75, 75, 0.25)',
					}}
				>
					Clear
				</button>
				<button onClick={() => handleOperation('÷')} style={buttonStyle}>
					÷
				</button>
				<button onClick={() => handleOperation('×')} style={buttonStyle}>
					×
				</button>

				{[7, 8, 9].map((num) => (
					<button key={num} onClick={() => handleNumber(String(num))} style={buttonStyle}>
						{num}
					</button>
				))}
				<button onClick={() => handleOperation('-')} style={buttonStyle}>
					−
				</button>

				{[4, 5, 6].map((num) => (
					<button key={num} onClick={() => handleNumber(String(num))} style={buttonStyle}>
						{num}
					</button>
				))}
				<button onClick={() => handleOperation('+')} style={buttonStyle}>
					+
				</button>

				{[1, 2, 3].map((num) => (
					<button key={num} onClick={() => handleNumber(String(num))} style={buttonStyle}>
						{num}
					</button>
				))}
				<button
					onClick={handleEquals}
					style={{
						...buttonStyle,
						gridRow: '5 / 7',
						backgroundColor: 'rgba(149, 165, 154, 0.32)',
					}}
				>
					=
				</button>

				<button onClick={() => handleNumber('0')} style={{ ...buttonStyle, gridColumn: '1 / 3' }}>
					0
				</button>
				<button onClick={() => handleNumber('.')} style={buttonStyle}>
					.
				</button>
			</div>
		</div>
	);
}
