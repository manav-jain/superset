import {
	pickSidebarTicket,
	type SidebarTicket,
} from "@superset/shared/workspace-ticket";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getHostServiceClientByUrl } from "@/lib/host-service/client";

const TICKETS_REFETCH_INTERVAL_MS = 60_000;

/** Each workspace's own tracker ticket. Empty on a host too old to serve tickets. */
export function useWorkspaceTickets(
	hostUrl: string | null,
	workspaceIds: string[],
): Map<string, SidebarTicket> {
	const { data } = useQuery({
		queryKey: ["workspace-tickets", hostUrl, [...workspaceIds].sort()],
		enabled: hostUrl !== null && workspaceIds.length > 0,
		refetchInterval: TICKETS_REFETCH_INTERVAL_MS,
		retry: false,
		networkMode: "always",
		placeholderData: (previous) => previous,
		queryFn: () =>
			getHostServiceClientByUrl(hostUrl ?? "").tickets.listByWorkspaces.query({
				workspaceIds,
			}),
	});

	return useMemo(() => {
		const tickets = new Map<string, SidebarTicket>();
		for (const workspace of data?.workspaces ?? []) {
			const ticket = pickSidebarTicket(workspace.tickets);
			if (ticket) tickets.set(workspace.workspaceId, ticket);
		}
		return tickets;
	}, [data]);
}
