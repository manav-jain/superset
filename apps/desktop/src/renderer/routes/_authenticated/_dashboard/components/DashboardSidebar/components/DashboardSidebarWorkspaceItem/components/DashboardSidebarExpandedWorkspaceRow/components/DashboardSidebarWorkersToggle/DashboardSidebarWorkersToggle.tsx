import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { HiChevronRight } from "react-icons/hi2";
import { useSidebarWorkspaceStatuses } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarWorkspaceStatusProvider";
import { StatusIndicator } from "renderer/screens/main/components/StatusIndicator";
import { useCollapsedMastersStore } from "renderer/stores/collapsed-masters";
import { getHighestPriorityStatus } from "shared/tabs-types";
import type { DashboardSidebarWorkspace } from "../../../../../../types";

interface DashboardSidebarWorkersToggleProps {
	masterId: string;
	workers: NonNullable<DashboardSidebarWorkspace["workers"]>;
	/** The chevron leads the row; the summary sits at its end and shows only while collapsed. */
	part: "chevron" | "summary";
}

/**
 * Shows or hides a master's workers. Collapsed, it carries their count and
 * most urgent status, so a hidden worker that needs input is still noticed.
 */
export function DashboardSidebarWorkersToggle({
	masterId,
	workers,
	part,
}: DashboardSidebarWorkersToggleProps) {
	const { t } = useLingui();
	const toggle = useCollapsedMastersStore((state) => state.toggle);
	const statuses = useSidebarWorkspaceStatuses();
	const { ids, isCollapsed } = workers;
	const workerStatus = isCollapsed
		? getHighestPriorityStatus(
				ids.map((id) => statuses.get(id)?.status ?? undefined),
			)
		: null;
	if (part === "summary" && !isCollapsed) return null;

	return (
		<button
			type="button"
			aria-expanded={!isCollapsed}
			aria-label={
				isCollapsed ? t({ message: "Expand" }) : t({ message: "Collapse" })
			}
			onClick={() => toggle(masterId)}
			className={cn(
				"flex items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
				part === "chevron" ? "size-4" : "h-5 min-w-5 gap-1 px-1",
			)}
		>
			{part === "chevron" ? (
				<HiChevronRight
					className={cn(
						"size-3 transition-transform duration-150",
						!isCollapsed && "rotate-90",
					)}
				/>
			) : (
				<>
					{workerStatus && <StatusIndicator status={workerStatus} />}
					<span className="text-[11px] tabular-nums">{ids.length}</span>
				</>
			)}
		</button>
	);
}
