import { WaveSpinner } from "@superset/ui/atoms/WaveSpinner";
import type { ReactNode } from "react";
import { StatusIndicator } from "renderer/screens/main/components/StatusIndicator";
import type { ActivePaneStatus } from "shared/tabs-types";
import type { DashboardSidebarWorkspace } from "../../../../../../types";

interface DashboardSidebarWorkspaceLeadIndicatorProps {
	workspaceStatus: ActivePaneStatus | null;
	isCreatePending: boolean;
	sandboxStatus?: DashboardSidebarWorkspace["sandboxStatus"];
}

/**
 * One glyph by precedence: the sandbox's own state (nothing runs in a dead
 * or unborn box), then live agent state, then idle.
 */
type LeadKind = "failed" | "creating" | "working" | "status" | "idle";

function pickLead({
	workspaceStatus,
	isCreatePending,
	sandboxStatus,
}: Required<DashboardSidebarWorkspaceLeadIndicatorProps>): {
	leadKind: LeadKind;
	lead: ReactNode;
} {
	if (sandboxStatus === "failed") {
		return { leadKind: "failed", lead: <StatusIndicator status="failed" /> };
	}
	if (isCreatePending || sandboxStatus === "provisioning") {
		return {
			leadKind: "creating",
			lead: <WaveSpinner className="text-muted-foreground/60" />,
		};
	}
	if (workspaceStatus === "working") {
		return {
			leadKind: "working",
			lead: <WaveSpinner className="text-foreground/80" />,
		};
	}
	if (workspaceStatus) {
		return {
			leadKind: "status",
			lead: <StatusIndicator status={workspaceStatus} />,
		};
	}
	return {
		leadKind: "idle",
		lead: <span className="size-1.5 rounded-full bg-muted-foreground/50" />,
	};
}

export function DashboardSidebarWorkspaceLeadIndicator({
	workspaceStatus,
	isCreatePending,
	sandboxStatus = null,
}: DashboardSidebarWorkspaceLeadIndicatorProps) {
	const { leadKind, lead } = pickLead({
		workspaceStatus,
		isCreatePending,
		sandboxStatus,
	});
	return (
		<span className="contents" data-lead={leadKind}>
			{lead}
		</span>
	);
}
