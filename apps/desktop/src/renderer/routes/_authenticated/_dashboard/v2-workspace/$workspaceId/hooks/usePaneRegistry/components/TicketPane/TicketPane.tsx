import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { cn } from "@superset/ui/utils";
import { workspaceTrpc } from "@superset/workspace-client";
import { LuCheck, LuCopy, LuExternalLink, LuRefreshCw } from "react-icons/lu";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";
import { WorkItemDetailState } from "renderer/routes/_authenticated/_dashboard/components/WorkItemDetailState";
import { PullRequestPageBody } from "renderer/routes/_authenticated/_dashboard/pull-requests/components/PullRequestPageBody";
import type { TicketPaneData } from "../../../../types";
import { TicketActivity } from "./components/TicketActivity";
import { TicketHtml } from "./components/TicketHtml";
import { TicketInfo } from "./components/TicketInfo";
import { TicketIntakeBar } from "./components/TicketIntakeBar";

const ACTION_CLASS_NAME =
	"rounded p-1 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground";

interface TicketPaneProps {
	data: TicketPaneData;
	onOpenTicket: (ticket: TicketPaneData) => void;
}

/** One tracker ticket: what it says, where it stands and what happened on it. Intake tickets can be triaged here. */
export function TicketPane({ data, onOpenTicket }: TicketPaneProps) {
	const { t } = useLingui();
	const { copyToClipboard, copied } = useCopyToClipboard();
	const detail = workspaceTrpc.tickets.get.useQuery(
		{ identifier: data.identifier },
		{ staleTime: 30_000, refetchOnWindowFocus: true, retry: false },
	);
	const ticket = detail.data;

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 flex-col">
			<div className="flex h-11 shrink-0 items-center gap-1 px-3">
				<span className="mr-auto font-mono text-xs text-muted-foreground">
					{data.identifier}
				</span>
				<button
					type="button"
					onClick={() => void detail.refetch()}
					disabled={detail.isFetching}
					aria-label={t({ message: "Refresh" })}
					title={t({ message: "Refresh" })}
					className={ACTION_CLASS_NAME}
				>
					<LuRefreshCw
						className={cn("size-3.5", detail.isFetching && "animate-spin")}
					/>
				</button>
				<button
					type="button"
					onClick={() => void copyToClipboard(data.url)}
					aria-label={t({ message: "Copy link" })}
					title={t({ message: "Copy link" })}
					className={ACTION_CLASS_NAME}
				>
					{copied ? (
						<LuCheck className="size-3.5" />
					) : (
						<LuCopy className="size-3.5" />
					)}
				</button>
				<button
					type="button"
					onClick={() => window.open(data.url, "_blank")}
					aria-label={t({ message: "Open in browser" })}
					title={t({ message: "Open in browser" })}
					className={ACTION_CLASS_NAME}
				>
					<LuExternalLink className="size-3.5" />
				</button>
			</div>
			{ticket ? (
				<PullRequestPageBody
					header={
						<>
							<h1 className="select-text break-words pb-4 text-xl font-semibold leading-tight tracking-tight">
								{ticket.title}
							</h1>
							{ticket.intake && (
								<TicketIntakeBar
									identifier={data.identifier}
									intake={ticket.intake}
								/>
							)}
						</>
					}
					info={() => (
						<TicketInfo ticket={ticket} onOpenTicket={onOpenTicket} />
					)}
				>
					{ticket.descriptionHtml.trim() ? (
						<TicketHtml html={ticket.descriptionHtml} />
					) : (
						<p className="text-sm italic text-muted-foreground">
							<Trans>No description provided.</Trans>
						</p>
					)}
					<TicketActivity ticket={ticket} />
				</PullRequestPageBody>
			) : detail.error ? (
				<WorkItemDetailState
					message={errorMessage(detail.error)}
					isError
					onRetry={() => void detail.refetch()}
				/>
			) : (
				<WorkItemDetailState message={t({ message: "Loading…" })} isLoading />
			)}
		</div>
	);
}
