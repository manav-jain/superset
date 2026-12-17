import type {
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "../../types";
import { getProjectChildrenWorkspaces } from "../projectChildren";

/**
 * Marks one lane's masters with their workers (workers of workers included)
 * and hides the workers under a collapsed master. The open workspace is never
 * hidden, so jumping to a worker always shows its row. Rows with no nesting,
 * and a lane with none, keep their identity for the memoized rows.
 *
 * Expects children from `nestChildWorkspaces`: no parent cycles. A parent
 * that a filter removed hides nothing.
 */
export function applyWorkerCollapse(
	children: DashboardSidebarProjectChild[],
	collapsedIds: readonly string[],
	activeWorkspaceId: string | null,
): DashboardSidebarProjectChild[] {
	const rows = getProjectChildrenWorkspaces(children);
	const rowsById = new Map(rows.map((row) => [row.id, row]));
	const parentOf = (row: DashboardSidebarWorkspace) =>
		row.parentWorkspaceId ? rowsById.get(row.parentWorkspaceId) : undefined;

	const workerIdsByMasterId = new Map<string, string[]>();
	const hiddenIds = new Set<string>();
	for (const row of rows) {
		for (let master = parentOf(row); master; master = parentOf(master)) {
			const workerIds = workerIdsByMasterId.get(master.id);
			if (workerIds) workerIds.push(row.id);
			else workerIdsByMasterId.set(master.id, [row.id]);
			if (collapsedIds.includes(master.id) && row.id !== activeWorkspaceId) {
				hiddenIds.add(row.id);
			}
		}
	}
	if (workerIdsByMasterId.size === 0) return children;

	const annotate = (
		row: DashboardSidebarWorkspace,
	): DashboardSidebarWorkspace => {
		const workerIds = workerIdsByMasterId.get(row.id);
		const isHiddenUnderMaster = hiddenIds.has(row.id);
		if (!workerIds && !isHiddenUnderMaster) return row;
		return {
			...row,
			isHiddenUnderMaster,
			workers: workerIds && {
				ids: workerIds,
				isCollapsed: collapsedIds.includes(row.id),
			},
		};
	};
	return children.map((child) =>
		child.type === "workspace"
			? { type: "workspace", workspace: annotate(child.workspace) }
			: {
					type: "section",
					section: {
						...child.section,
						workspaces: child.section.workspaces.map(annotate),
					},
				},
	);
}
