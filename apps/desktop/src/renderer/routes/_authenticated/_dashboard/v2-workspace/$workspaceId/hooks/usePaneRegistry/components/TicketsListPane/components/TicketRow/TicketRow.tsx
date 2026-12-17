import { useLingui } from "@lingui/react/macro";
import { Avatar, AvatarFallback, AvatarImage } from "@superset/ui/avatar";
import { cn } from "@superset/ui/utils";
import { LuUnlink } from "react-icons/lu";
import { pullRequestClickProps } from "renderer/lib/github/pullRequestClickProps";
import { PriorityIcon } from "renderer/routes/_authenticated/_dashboard/tasks/components/TasksView/components/shared/PriorityIcon";
import { TicketStateIcon } from "../../../TicketStateIcon";
import type { WorkspaceTicket } from "../../types";

interface TicketRowProps {
	ticket: WorkspaceTicket;
	onOpen: () => void;
	onUnlink: () => void;
}

export function TicketRow({ ticket, onOpen, onUnlink }: TicketRowProps) {
	const { t } = useLingui();
	const [assignee] = ticket.assignees;
	const isClosed =
		ticket.state.group === "completed" || ticket.state.group === "cancelled";
	const sourceLabel =
		ticket.source === "session"
			? t({ message: "From an agent session in this workspace" })
			: ticket.source === "manual"
				? t({ message: "Linked by you" })
				: t({ message: "Named in this workspace's branch or pull requests" });

	return (
		<div className="group flex items-center gap-1.5 px-2 py-1 hover:bg-accent/50">
			<button
				type="button"
				{...pullRequestClickProps(ticket.url, (event) => {
					if (event.shiftKey) window.open(ticket.url, "_blank");
					else onOpen();
				})}
				title={ticket.title}
				className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
			>
				<span title={ticket.state.name} className="shrink-0">
					<TicketStateIcon state={ticket.state} />
				</span>
				<span
					className="shrink-0 font-mono text-[11px] text-muted-foreground"
					title={sourceLabel}
				>
					{ticket.identifier}
				</span>
				<span
					className={cn(
						"min-w-0 flex-1 truncate text-xs",
						isClosed && "text-muted-foreground",
					)}
				>
					{ticket.title}
				</span>
			</button>
			<button
				type="button"
				onClick={onUnlink}
				aria-label={t({ message: `Unlink ticket ${ticket.identifier}` })}
				title={t({ message: "Unlink" })}
				className="hidden shrink-0 text-muted-foreground hover:text-foreground group-hover:flex group-focus-within:flex"
			>
				<LuUnlink className="size-3" />
			</button>
			{ticket.priority !== "none" && (
				<PriorityIcon
					priority={ticket.priority}
					statusType={ticket.state.group}
					className="size-3 shrink-0"
				/>
			)}
			{assignee && (
				<Avatar
					className="size-4 shrink-0 rounded-full"
					title={ticket.assignees.map((person) => person.name).join(", ")}
				>
					<AvatarImage
						src={assignee.avatarUrl ?? undefined}
						referrerPolicy="no-referrer"
						alt=""
					/>
					<AvatarFallback className="text-[8px]">
						{assignee.name.slice(0, 1).toUpperCase()}
					</AvatarFallback>
				</Avatar>
			)}
		</div>
	);
}
