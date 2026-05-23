import { useMemo } from 'react';
import { useAppNotifications } from '../../shell/model/useAppNotifications';
import { useShellStore } from '../../shell/model/useShellStore';

type ProcessSummary = {
	id: string;
	processId: string;
	appId: string;
	title: string;
	status: 'running' | 'minimized';
	startedAt: string;
	lastFocusedAt: string;
	estimatedMemoryMb: number;
};

function estimateMemoryMb(appId: string): number {
	const seed = Array.from(appId).reduce((sum, char) => sum + char.charCodeAt(0), 0);
	return 40 + (seed % 140);
}

export function TaskManagerPanel(): JSX.Element {
	const { notify } = useAppNotifications({
		appId: 'task-manager',
		appName: 'Task Manager',
	});

	const windows = useShellStore((state) => state.windows);
	const focusWindow = useShellStore((state) => state.focusWindow);
	const restoreWindow = useShellStore((state) => state.restoreWindow);
	const minimizeWindow = useShellStore((state) => state.minimizeWindow);
	const terminateWindow = useShellStore((state) => state.terminateWindow);

	const processes = useMemo<ProcessSummary[]>(() => {
		return [...windows]
			.sort((left, right) => right.lastFocusedAt - left.lastFocusedAt)
			.map((windowItem) => ({
				id: windowItem.id,
				processId: windowItem.processId,
				appId: windowItem.appId,
				title: windowItem.title,
				status: windowItem.minimized ? 'minimized' : 'running',
				startedAt: new Date(windowItem.createdAt).toLocaleTimeString(),
				lastFocusedAt: new Date(windowItem.lastFocusedAt).toLocaleTimeString(),
				estimatedMemoryMb: estimateMemoryMb(windowItem.appId),
			}));
	}, [windows]);

	const totals = useMemo(() => {
		return {
			running: processes.filter((entry) => entry.status === 'running').length,
			minimized: processes.filter((entry) => entry.status === 'minimized').length,
			memoryMb: processes.reduce((sum, entry) => sum + entry.estimatedMemoryMb, 0),
		};
	}, [processes]);

	return (
		<section className='task-manager-panel'>
			<header className='task-manager-header'>
				<h3>Task Manager</h3>
				<p>
					Running: {totals.running} · Minimized: {totals.minimized} · Memory: {totals.memoryMb} MB
				</p>
			</header>

			{processes.length === 0 ? (
				<p>No active app processes.</p>
			) : (
				<div className='task-manager-table-wrap'>
					<table className='task-manager-table'>
						<thead>
							<tr>
								<th>App</th>
								<th>Process</th>
								<th>Status</th>
								<th>Memory</th>
								<th>Started</th>
								<th>Last Focus</th>
								<th>Actions</th>
							</tr>
						</thead>
						<tbody>
							{processes.map((process) => (
								<tr key={process.id}>
									<td>{process.title}</td>
									<td>{process.processId.slice(0, 8)}</td>
									<td>{process.status}</td>
									<td>{process.estimatedMemoryMb} MB</td>
									<td>{process.startedAt}</td>
									<td>{process.lastFocusedAt}</td>
									<td>
										<div className='task-manager-actions'>
											<button
												type='button'
												onClick={() => {
													restoreWindow(process.id);
													focusWindow(process.id);
												}}
											>
												Focus
											</button>
											<button
												type='button'
												onClick={() => {
													if (process.status === 'running') {
														minimizeWindow(process.id);
													} else {
														restoreWindow(process.id);
													}
												}}
											>
												{process.status === 'running' ? 'Minimize' : 'Resume'}
											</button>
											<button
												type='button'
												className='task-manager-end-task'
												onClick={() => {
													notify(`Ended ${process.title}`);
													terminateWindow(process.id);
												}}
											>
												End Task
											</button>
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
