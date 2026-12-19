import { StatusIcon } from "renderer/routes/_authenticated/_dashboard/tasks/components/TasksView/components/shared/StatusIcon";
import type { WorkspaceTicket } from "../TicketsListPane/types";

/** The tracker's own state colour, on the shape Paradev tasks use for that kind of state. */
export function TicketStateIcon({
	state,
}: {
	state: WorkspaceTicket["state"];
}) {
	return (
		<StatusIcon
			type={
				state.group === "cancelled"
					? "canceled"
					: state.group === "triage"
						? "backlog"
						: state.group
			}
			color={state.color || "currentColor"}
		/>
	);
}
