import {
	pickSidebarTicket,
	type SidebarTicket,
} from "@superset/shared/workspace-ticket";
import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useVisibleSidebarWorkspaceIds } from "renderer/routes/_authenticated/hooks/useVisibleSidebarWorkspaceIds";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

const TICKETS_REFETCH_INTERVAL_MS = 60_000;

const DashboardSidebarTicketsContext = createContext<
	Map<string, SidebarTicket>
>(new Map());

// ponytail: local-host workspaces only; remote hosts get a per-host query like ports if they need pills.
export function DashboardSidebarTicketsProvider({
	children,
}: {
	children: ReactNode;
}) {
	const { activeHostUrl, machineId } = useLocalHostService();
	const visibleWorkspaceIds = useVisibleSidebarWorkspaceIds();
	const { workspaces } = useHostWorkspaces();
	const workspaceIds = useMemo(
		() =>
			workspaces
				.filter(
					(workspace) =>
						workspace.hostId === machineId &&
						visibleWorkspaceIds.has(workspace.id),
				)
				.map((workspace) => workspace.id)
				.sort(),
		[workspaces, machineId, visibleWorkspaceIds],
	);

	const { data } = useQuery({
		queryKey: ["sidebar-tickets", activeHostUrl, workspaceIds],
		enabled: Boolean(activeHostUrl) && workspaceIds.length > 0,
		refetchInterval: TICKETS_REFETCH_INTERVAL_MS,
		queryFn: () =>
			getHostServiceClientByUrl(
				activeHostUrl as string,
			).tickets.listByWorkspaces.query({ workspaceIds }),
	});

	const ticketsByWorkspaceId = useMemo(() => {
		const map = new Map<string, SidebarTicket>();
		for (const workspace of data?.workspaces ?? []) {
			const ticket = pickSidebarTicket(workspace.tickets);
			if (ticket) map.set(workspace.workspaceId, ticket);
		}
		return map;
	}, [data]);

	return (
		<DashboardSidebarTicketsContext.Provider value={ticketsByWorkspaceId}>
			{children}
		</DashboardSidebarTicketsContext.Provider>
	);
}

export function useSidebarWorkspaceTicket(
	workspaceId: string,
): SidebarTicket | null {
	return useContext(DashboardSidebarTicketsContext).get(workspaceId) ?? null;
}
