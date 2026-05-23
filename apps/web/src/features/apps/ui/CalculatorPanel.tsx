import { useEffect, useRef, useState } from 'react';

type CalculatorOperation = '+' | '-' | '×' | '÷';

function formatResult(value: number): string {
	if (!Number.isFinite(value)) {
		return 'Error';
	}

	const normalizedValue = Number.parseFloat(value.toPrecision(12));
	return String(normalizedValue);
}

export function CalculatorPanel(): JSX.Element {
	const panelRef = useRef<HTMLDivElement | null>(null);
	const [display, setDisplay] = useState('0');
	const [previousValue, setPreviousValue] = useState<number | null>(null);
	const [operation, setOperation] = useState<CalculatorOperation | null>(null);
	const [waitingForNewValue, setWaitingForNewValue] = useState(false);

	useEffect(() => {
		panelRef.current?.focus({ preventScroll: true });
	}, []);

	function handleDigit(num: string): void {
		if (display === 'Error') {
			setDisplay(num);
			setWaitingForNewValue(false);
			return;
		}

		if (waitingForNewValue) {
			setDisplay(num);
			setWaitingForNewValue(false);
		} else {
			setDisplay(display === '0' ? num : display + num);
		}
	}

	function handleDecimal(): void {
		if (display === 'Error') {
			setDisplay('0.');
			setWaitingForNewValue(false);
			return;
		}

		if (waitingForNewValue) {
			setDisplay('0.');
			setWaitingForNewValue(false);
			return;
		}

		if (!display.includes('.')) {
			setDisplay((current) => `${current}.`);
		}
	}

	function handleOperation(op: CalculatorOperation): void {
		if (display === 'Error') {
			return;
		}

		const currentValue = parseFloat(display);
		if (!Number.isFinite(currentValue)) {
			return;
		}

		if (previousValue === null) {
			setPreviousValue(currentValue);
		} else if (operation && !waitingForNewValue) {
			const result = compute(previousValue, currentValue, operation);
			if (!Number.isFinite(result)) {
				setDisplay('Error');
				setPreviousValue(null);
				setOperation(null);
				setWaitingForNewValue(true);
				return;
			}

			setDisplay(formatResult(result));
			setPreviousValue(result);
		}

		setOperation(op);
		setWaitingForNewValue(true);
	}

	function handleEquals(): void {
		if (display === 'Error') {
			return;
		}

		const currentValue = parseFloat(display);
		if (!Number.isFinite(currentValue)) {
			return;
		}

		if (previousValue !== null && operation) {
			const result = compute(previousValue, currentValue, operation);
			if (!Number.isFinite(result)) {
				setDisplay('Error');
				setPreviousValue(null);
				setOperation(null);
				setWaitingForNewValue(true);
				return;
			}

			setDisplay(formatResult(result));
			setPreviousValue(null);
			setOperation(null);
			setWaitingForNewValue(true);
		}
	}

	function handleToggleSign(): void {
		if (display === 'Error') {
			return;
		}

		const currentValue = parseFloat(display);
		if (!Number.isFinite(currentValue) || currentValue === 0) {
			return;
		}

		setDisplay(formatResult(currentValue * -1));
	}

	function handlePercent(): void {
		if (display === 'Error') {
			return;
		}

		const currentValue = parseFloat(display);
		if (!Number.isFinite(currentValue)) {
			return;
		}

		setDisplay(formatResult(currentValue / 100));
	}

	function handleClear(): void {
		setDisplay('0');
		setPreviousValue(null);
		setOperation(null);
		setWaitingForNewValue(false);
	}

	function handleBackspace(): void {
		if (display === 'Error') {
			handleClear();
			return;
		}

		if (waitingForNewValue) {
			return;
		}

		setDisplay((current) => {
			if (current.length <= 1 || (current.length === 2 && current.startsWith('-'))) {
				return '0';
			}

			return current.slice(0, -1);
		});
	}

	function compute(left: number, right: number, op: CalculatorOperation): number {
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

	const clearLabel =
		display === '0' && previousValue === null && operation === null ? 'AC' : 'C';

	const expression =
		previousValue !== null && operation !== null
			? `${formatResult(previousValue)} ${operation}`
			: '\u00A0';

	function getOperatorClass(target: CalculatorOperation): string {
		const isActive = operation === target && waitingForNewValue;
		return isActive
			? 'calculator-btn calculator-btn--operator is-active'
			: 'calculator-btn calculator-btn--operator';
	}

	function handleKeyboardInput(event: React.KeyboardEvent<HTMLDivElement>): void {
		if (event.metaKey || event.ctrlKey || event.altKey) {
			return;
		}

		const { key } = event;

		if (/^[0-9]$/.test(key)) {
			event.preventDefault();
			handleDigit(key);
			return;
		}

		if (key === '.' || key === ',') {
			event.preventDefault();
			handleDecimal();
			return;
		}

		if (key === '+' || key === '-') {
			event.preventDefault();
			handleOperation(key);
			return;
		}

		if (key === '*' || key.toLowerCase() === 'x') {
			event.preventDefault();
			handleOperation('×');
			return;
		}

		if (key === '/') {
			event.preventDefault();
			handleOperation('÷');
			return;
		}

		if (key === '=' || key === 'Enter') {
			event.preventDefault();
			handleEquals();
			return;
		}

		if (key === 'Backspace') {
			event.preventDefault();
			handleBackspace();
			return;
		}

		if (key === '%') {
			event.preventDefault();
			handlePercent();
			return;
		}

		if (key === 'F9') {
			event.preventDefault();
			handleToggleSign();
			return;
		}

		if (key === 'Escape' || key === 'Delete' || key.toLowerCase() === 'c') {
			event.preventDefault();
			handleClear();
		}
	}

	return (
		<div
			ref={panelRef}
			className='calculator-panel'
			tabIndex={0}
			onKeyDown={handleKeyboardInput}
			onPointerDown={() => panelRef.current?.focus({ preventScroll: true })}
		>
			<div className='calculator-header'>
				<p className='calculator-title'>Calculator</p>
				<div className='calculator-display-shell'>
					<p className='calculator-expression'>{expression}</p>
					<output className='calculator-display' aria-live='polite'>
						{display}
					</output>
				</div>
				<p className='calculator-shortcuts'>
					Keys: 0-9, + - * /, Enter, Backspace, Esc
				</p>
			</div>

			<div className='calculator-keypad' role='group' aria-label='Calculator keypad'>
				<button type='button' onClick={handleClear} className='calculator-btn calculator-btn--utility'>
					{clearLabel}
				</button>
				<button
					type='button'
					onClick={handleToggleSign}
					className='calculator-btn calculator-btn--utility'
				>
					±
				</button>
				<button
					type='button'
					onClick={handlePercent}
					className='calculator-btn calculator-btn--utility'
				>
					%
				</button>
				<button type='button' onClick={() => handleOperation('÷')} className={getOperatorClass('÷')}>
					÷
				</button>

				{['7', '8', '9'].map((num) => (
					<button
						key={num}
						type='button'
						onClick={() => handleDigit(num)}
						className='calculator-btn calculator-btn--digit'
					>
						{num}
					</button>
				))}
				<button type='button' onClick={() => handleOperation('×')} className={getOperatorClass('×')}>
					×
				</button>

				{['4', '5', '6'].map((num) => (
					<button
						key={num}
						type='button'
						onClick={() => handleDigit(num)}
						className='calculator-btn calculator-btn--digit'
					>
						{num}
					</button>
				))}
				<button type='button' onClick={() => handleOperation('-')} className={getOperatorClass('-')}>
					−
				</button>

				{['1', '2', '3'].map((num) => (
					<button
						key={num}
						type='button'
						onClick={() => handleDigit(num)}
						className='calculator-btn calculator-btn--digit'
					>
						{num}
					</button>
				))}
				<button type='button' onClick={() => handleOperation('+')} className={getOperatorClass('+')}>
					+
				</button>

				<button
					type='button'
					onClick={() => handleDigit('0')}
					className='calculator-btn calculator-btn--digit calculator-btn--zero'
				>
					0
				</button>
				<button type='button' onClick={handleDecimal} className='calculator-btn calculator-btn--digit'>
					.
				</button>
				<button type='button' onClick={handleEquals} className='calculator-btn calculator-btn--equals'>
					=
				</button>
			</div>
		</div>
	);
}
