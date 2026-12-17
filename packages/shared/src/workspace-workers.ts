/**
 * Every workspace nested under `masterId`, workers of workers included,
 * deepest first so a worker always comes before the one it is nested under.
 * Pass live workspaces only: an archived one ends its branch of the tree, as
 * it does in the sidebar.
 */
export function collectWorkers<
	T extends { id: string; parentWorkspaceId?: string | null },
>(workspaces: readonly T[], masterId: string): T[] {
	const seen = new Set([masterId]);
	const found: T[] = [];
	for (let level = [masterId]; level.length > 0; ) {
		const workers = workspaces.filter(
			(row) =>
				row.parentWorkspaceId != null &&
				level.includes(row.parentWorkspaceId) &&
				!seen.has(row.id),
		);
		for (const row of workers) seen.add(row.id);
		found.push(...workers);
		level = workers.map((row) => row.id);
	}
	return found.reverse();
}
