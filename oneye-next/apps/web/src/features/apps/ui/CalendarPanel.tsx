import { useState } from 'react';

type CalendarEvent = {
	date: string;
	title: string;
};

export function CalendarPanel(): JSX.Element {
	const [currentDate, setCurrentDate] = useState(new Date());
	const [events, setEvents] = useState<CalendarEvent[]>([
		{ date: new Date().toISOString().split('T')[0] ?? '', title: 'Today' },
	]);
	const [selectedDate, setSelectedDate] = useState<string | null>(null);
	const [eventTitle, setEventTitle] = useState('');

	function getDaysInMonth(date: Date): number {
		return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
	}

	function getFirstDayOfMonth(date: Date): number {
		return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
	}

	function getPreviousMonth(): void {
		setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
	}

	function getNextMonth(): void {
		setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1));
	}

	function addEvent(): void {
		if (!selectedDate || !eventTitle.trim()) return;

		setEvents([...events, { date: selectedDate, title: eventTitle }]);
		setEventTitle('');
	}

	function deleteEvent(date: string, title: string): void {
		setEvents(events.filter((e) => !(e.date === date && e.title === title)));
	}

	const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
	const daysInMonth = getDaysInMonth(currentDate);
	const firstDay = getFirstDayOfMonth(currentDate);
	const days = [];

	// Empty cells for days before month starts
	for (let i = 0; i < firstDay; i++) {
		days.push(null);
	}

	// Days of the month
	for (let i = 1; i <= daysInMonth; i++) {
		days.push(i);
	}

	const formatDate = (day: number): string => {
		const year = currentDate.getFullYear();
		const month = String(currentDate.getMonth() + 1).padStart(2, '0');
		const d = String(day).padStart(2, '0');
		return `${year}-${month}-${d}`;
	};

	const getDayEvents = (date: string): CalendarEvent[] => events.filter((e) => e.date === date);

	return (
		<div
			style={{
				padding: '1rem',
				height: '100%',
				display: 'grid',
				gridTemplateRows: 'auto 1fr auto auto',
				gap: '1rem',
				overflow: 'auto',
				background: 'rgba(19, 24, 31, 0.45)',
			}}
		>
			{/* Month navigation */}
			<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
				<button
					onClick={getPreviousMonth}
					style={{
						padding: '0.4rem 0.8rem',
						backgroundColor: 'var(--color-accent)',
						color: 'var(--color-accent-contrast)',
						border: 0,
						borderRadius: '8px',
						cursor: 'pointer',
					}}
				>
					← Previous
				</button>
				<h2 style={{ margin: 0, flex: 1, textAlign: 'center' }}>{monthName}</h2>
				<button
					onClick={getNextMonth}
					style={{
						padding: '0.4rem 0.8rem',
						backgroundColor: 'var(--color-accent)',
						color: 'var(--color-accent-contrast)',
						border: 0,
						borderRadius: '8px',
						cursor: 'pointer',
					}}
				>
					Next →
				</button>
			</div>

			{/* Calendar grid */}
			<div
				style={{
					display: 'grid',
					gridTemplateColumns: 'repeat(7, 1fr)',
					gap: '0.4rem',
					minHeight: 0,
					overflow: 'auto',
				}}
			>
				{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
					<div
						key={day}
						style={{
							textAlign: 'center',
							fontWeight: 'bold',
							fontSize: '0.8rem',
							padding: '0.4rem',
							backgroundColor: 'rgba(255, 255, 255, 0.08)',
							borderRadius: '6px',
						}}
					>
						{day}
					</div>
				))}

				{days.map((day, idx) => {
					if (day === null) {
						return (
							<div
								key={`empty-${idx}`}
								style={{
									backgroundColor: 'rgba(255, 255, 255, 0.04)',
									borderRadius: '6px',
									minHeight: '3rem',
								}}
							/>
						);
					}

					const dateStr = formatDate(day);
					const dayEvents = getDayEvents(dateStr);
					const isSelected = selectedDate === dateStr;

					return (
						<button
							key={day}
							onClick={() => setSelectedDate(dateStr)}
							style={{
								padding: '0.5rem',
								minHeight: '3rem',
								backgroundColor: isSelected ? 'var(--color-accent)' : 'rgba(255, 255, 255, 0.07)',
								color: isSelected ? 'var(--color-accent-contrast)' : 'var(--color-text)',
								border: `1px solid ${isSelected ? 'var(--color-accent)' : 'rgba(255,255,255,0.14)'}`,
								borderRadius: '8px',
								cursor: 'pointer',
								display: 'flex',
								flexDirection: 'column',
								alignItems: 'center',
								justifyContent: 'flex-start',
								gap: '0.2rem',
								fontSize: '0.75rem',
								overflow: 'hidden',
							}}
						>
							<strong>{day}</strong>
							{dayEvents.length > 0 && (
								<div
									style={{
										fontSize: '0.6rem',
										opacity: 0.7,
										color: 'currentColor',
										overflow: 'hidden',
										textOverflow: 'ellipsis',
										width: '100%',
									}}
								>
									●
								</div>
							)}
						</button>
					);
				})}
			</div>

			{/* Event list for selected date */}
			{selectedDate && (
				<div
					style={{
						padding: '0.75rem',
						background: 'rgba(21, 26, 34, 0.62)',
						borderRadius: '10px',
						border: '1px solid rgba(255, 255, 255, 0.12)',
					}}
				>
					<h4 style={{ margin: '0 0 0.5rem 0' }}>{selectedDate}</h4>
					<div style={{ display: 'grid', gap: '0.4rem', maxHeight: '120px', overflow: 'auto' }}>
						{getDayEvents(selectedDate).map((event, idx) => (
							<div
								key={idx}
								style={{
									display: 'flex',
									justifyContent: 'space-between',
									alignItems: 'center',
									padding: '0.4rem',
									backgroundColor: 'white',
									background: 'rgba(8, 12, 16, 0.72)',
									borderRadius: '8px',
									border: '1px solid rgba(255, 255, 255, 0.12)',
									fontSize: '0.85rem',
								}}
							>
								<span>{event.title}</span>
								<button
									onClick={() => deleteEvent(selectedDate, event.title)}
									style={{
										padding: '0.2rem 0.4rem',
										backgroundColor: '#b94b4b',
										color: 'white',
										border: 0,
										borderRadius: '2px',
										cursor: 'pointer',
										fontSize: '0.7rem',
									}}
								>
									Delete
								</button>
							</div>
						))}
					</div>
				</div>
			)}

			{/* Add event form */}
			{selectedDate && (
				<div style={{ display: 'grid', gap: '0.5rem' }}>
					<input
						type='text'
						placeholder='Add a reminder...'
						value={eventTitle}
						onChange={(e) => setEventTitle(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === 'Enter') addEvent();
						}}
						style={{
							padding: '0.5rem',
							border: '1px solid rgba(255, 255, 255, 0.16)',
							borderRadius: '8px',
							background: 'rgba(8, 12, 16, 0.72)',
							color: 'var(--color-text)',
							fontSize: '0.9rem',
						}}
					/>
					<button
						onClick={addEvent}
						style={{
							padding: '0.5rem',
							backgroundColor: 'var(--color-accent)',
							color: 'var(--color-accent-contrast)',
							border: 0,
							borderRadius: '8px',
							cursor: 'pointer',
						}}
					>
						Add Reminder
					</button>
				</div>
			)}
		</div>
	);
}
