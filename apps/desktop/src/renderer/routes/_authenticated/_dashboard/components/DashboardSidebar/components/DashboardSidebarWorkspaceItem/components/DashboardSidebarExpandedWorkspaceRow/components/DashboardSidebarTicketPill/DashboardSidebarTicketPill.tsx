import { useNavigate } from "@tanstack/react-router";
import { pullRequestClickProps } from "renderer/lib/github/pullRequestClickProps";
import { useSidebarWorkspaceTicket } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarTicketsProvider";
import { navigateToV2Workspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useTicketPaneIntent } from "renderer/stores/ticket-pane-intent";

/** The workspace's ticket. A click opens it in the workspace; Cmd/Shift/middle-click opens the tracker. */
export function DashboardSidebarTicketPill({
	workspaceId,
}: {
	workspaceId: string;
}) {
	const navigate = useNavigate();
	const ticket = useSidebarWorkspaceTicket(workspaceId);
	if (!ticket) return null;

	return (
		<button
			type="button"
			title={`${ticket.identifier} · ${ticket.title}`}
			{...pullRequestClickProps(ticket.url, (event) => {
				event.stopPropagation();
				if (event.shiftKey) {
					window.open(ticket.url, "_blank");
					return;
				}
				useTicketPaneIntent.getState().request({
					workspaceId,
					identifier: ticket.identifier,
					url: ticket.url,
				});
				void navigateToV2Workspace(workspaceId, navigate);
			})}
			className="mr-1.5 shrink-0 cursor-pointer rounded bg-foreground/[0.07] px-1 py-px font-mono text-[10.5px] leading-4 text-muted-foreground hover:bg-foreground/15 hover:text-foreground"
		>
			{ticket.shortId}
		</button>
	);
}
