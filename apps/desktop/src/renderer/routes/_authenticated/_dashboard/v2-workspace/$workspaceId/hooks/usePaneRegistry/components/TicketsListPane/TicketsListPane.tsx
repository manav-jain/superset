import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { cn } from "@superset/ui/utils";
import { workspaceTrpc } from "@superset/workspace-client";
import { useMemo, useState } from "react";
import { LuRefreshCw } from "react-icons/lu";
import type { TicketPaneData } from "../../../../types";
import { collectWorkspaceTree } from "../../../../utils/collectWorkspaceTree";
import { TicketRow } from "./components/TicketRow";
import { TicketsEmpty } from "./components/TicketsEmpty";
import type { WorkspaceTicket } from "./types";

const POLL_MS = 10_000;
const SYNCING_POLL_MS = 1_500;

const STATE_ORDER: Record<WorkspaceTicket["state"]["group"], number> = {
	triage: 0,
	started: 1,
	unstarted: 2,
	backlog: 3,
	completed: 4,
	cancelled: 5,
};

interface TicketsListPaneProps {
	workspaceId: string;
	onOpenTicket: (ticket: TicketPaneData) => void;
}

/** The tracker tickets linked to the workspace and to its workers, work in progress first. */
export function TicketsListPane({
	workspaceId,
	onOpenTicket,
}: TicketsListPaneProps) {
	const { t } = useLingui();
	const utils = workspaceTrpc.useUtils();
	const [reference, setReference] = useState("");
	const workspacesQuery = workspaceTrpc.workspace.list.useQuery(
		{ includeArchived: true },
		{ staleTime: 30_000 },
	);
	const workspaceIds = useMemo(
		() =>
			collectWorkspaceTree(workspacesQuery.data ?? [], workspaceId).map(
				(node) => node.id,
			),
		[workspacesQuery.data, workspaceId],
	);
	const list = workspaceTrpc.tickets.listByWorkspaces.useQuery(
		{ workspaceIds },
		{
			refetchInterval: (query) =>
				query.state.data?.syncing ? SYNCING_POLL_MS : POLL_MS,
			refetchOnWindowFocus: true,
			placeholderData: (previous) => previous,
		},
	);
	const reload = () => utils.tickets.listByWorkspaces.invalidate();
	const link = workspaceTrpc.tickets.link.useMutation({
		onSuccess: () => {
			setReference("");
			void reload();
		},
	});
	const unlink = workspaceTrpc.tickets.unlink.useMutation();
	const refresh = workspaceTrpc.tickets.refresh.useMutation({
		onSettled: () => void reload(),
	});

	const tickets = useMemo(() => {
		const owners = new Map<
			string,
			{ ticket: WorkspaceTicket; workspaceIds: string[] }
		>();
		for (const workspace of list.data?.workspaces ?? []) {
			for (const ticket of workspace.tickets) {
				const known = owners.get(ticket.identifier);
				if (known) known.workspaceIds.push(workspace.workspaceId);
				else
					owners.set(ticket.identifier, {
						ticket,
						workspaceIds: [workspace.workspaceId],
					});
			}
		}
		return [...owners.values()].sort(
			(a, b) =>
				STATE_ORDER[a.ticket.state.group] - STATE_ORDER[b.ticket.state.group],
		);
	}, [list.data]);
	const linkedCount = tickets.length;
	const openCount = tickets.filter(
		({ ticket }) => STATE_ORDER[ticket.state.group] < STATE_ORDER.completed,
	).length;

	if (list.data && !list.data.configured) {
		return (
			<TicketsEmpty title={<Trans>Tracker not connected</Trans>}>
				<Trans>
					Add the Plane MCP server to Claude Code on this machine, with its URL,
					workspace and API key. Tickets then show here.
				</Trans>
			</TicketsEmpty>
		);
	}

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 flex-col">
			<div className="min-h-0 flex-1 overflow-y-auto py-1">
				{list.error && (
					<p className="px-3 py-2 text-[11px] text-destructive">
						{errorMessage(list.error)}
					</p>
				)}
				{linkedCount > 0 ? (
					tickets.map(({ ticket, workspaceIds: ownerIds }) => (
						<TicketRow
							key={ticket.identifier}
							ticket={ticket}
							onOpen={() =>
								onOpenTicket({
									identifier: ticket.identifier,
									url: ticket.url,
								})
							}
							onUnlink={() =>
								void Promise.allSettled(
									ownerIds.map((ownerId) =>
										unlink.mutateAsync({
											workspaceId: ownerId,
											identifier: ticket.identifier,
										}),
									),
								).then(reload)
							}
						/>
					))
				) : list.data?.syncing ? (
					<TicketsEmpty title={<Trans>Looking for tickets…</Trans>} />
				) : list.data ? (
					<TicketsEmpty title={<Trans>No linked tickets</Trans>}>
						<Trans>
							Tickets you name in a prompt, and tickets an agent files or
							updates from this workspace or its workers, land here. Link others
							by URL or id.
						</Trans>
					</TicketsEmpty>
				) : null}
			</div>
			<form
				className="space-y-1 border-t px-2 py-2"
				onSubmit={(event) => {
					event.preventDefault();
					if (reference.trim()) link.mutate({ workspaceId, reference });
				}}
			>
				<div className="flex gap-1.5">
					<Input
						value={reference}
						onChange={(event) => setReference(event.target.value)}
						placeholder={t({ message: "Ticket URL or BACKEND-123" })}
						className="h-7 text-xs"
					/>
					<Button
						type="submit"
						size="sm"
						variant="secondary"
						className="h-7"
						disabled={link.isPending || !reference.trim()}
					>
						{link.isPending ? <Trans>Linking…</Trans> : <Trans>Link</Trans>}
					</Button>
				</div>
				{link.error && (
					<p className="text-[11px] text-destructive">
						{errorMessage(link.error)}
					</p>
				)}
				<div className="flex items-center justify-between gap-1.5">
					<p className="text-[11px] text-muted-foreground">
						<Trans>
							{openCount} open · {linkedCount} linked
						</Trans>
					</p>
					<button
						type="button"
						onClick={() =>
							refresh.mutate({
								identifiers: tickets.map(({ ticket }) => ticket.identifier),
							})
						}
						disabled={refresh.isPending || linkedCount === 0}
						aria-label={t({ message: "Refresh tickets" })}
						title={
							refresh.error
								? errorMessage(refresh.error)
								: t({ message: "Refresh tickets" })
						}
						className={cn(
							"shrink-0 text-muted-foreground hover:text-foreground",
							refresh.error && "text-destructive",
						)}
					>
						<LuRefreshCw
							className={cn("size-3", refresh.isPending && "animate-spin")}
						/>
					</button>
				</div>
			</form>
		</div>
	);
}
