interface Nestable {
	id: string;
	parentWorkspaceId?: string | null;
}

export interface NestedRow<T> {
	row: T;
	depth: number;
	/** Set on a master: its workers, workers of workers included. */
	workers: { ids: string[]; collapsed: boolean } | null;
}

/**
 * Puts each worker after its master, keeping the given order at every level,
 * and leaves out the workers of a collapsed master. A worker whose master is
 * not in `rows`, or that `isLifted` picks out (a pinned one), is a plain row.
 */
export function nestWorkers<T extends Nestable>(
	rows: T[],
	isCollapsed: (id: string) => boolean,
	isLifted: (id: string) => boolean = () => false,
): NestedRow<T>[] {
	const ids = new Set(rows.map((row) => row.id));
	const roots: T[] = [];
	const workersByMaster = new Map<string, T[]>();
	for (const row of rows) {
		const masterId = row.parentWorkspaceId;
		if (!masterId || !ids.has(masterId) || isLifted(row.id)) {
			roots.push(row);
			continue;
		}
		const group = workersByMaster.get(masterId);
		if (group) group.push(row);
		else workersByMaster.set(masterId, [row]);
	}

	const placed = new Set<string>();
	const place = (row: T, depth: number): NestedRow<T>[] => {
		if (placed.has(row.id)) return [];
		placed.add(row.id);
		const below = (workersByMaster.get(row.id) ?? []).flatMap((worker) =>
			place(worker, depth + 1),
		);
		if (below.length === 0) return [{ row, depth, workers: null }];
		const collapsed = isCollapsed(row.id);
		const workers = { ids: collectIds(row.id), collapsed };
		return [{ row, depth, workers }, ...(collapsed ? [] : below)];
	};
	const collectIds = (masterId: string): string[] =>
		(workersByMaster.get(masterId) ?? []).flatMap((worker) => [
			worker.id,
			...collectIds(worker.id),
		]);

	const nested = roots.flatMap((row) => place(row, 0));
	const inCycle = rows.filter((row) => !placed.has(row.id));
	return [
		...nested,
		...inCycle.map((row) => ({ row, depth: 0, workers: null })),
	];
}
