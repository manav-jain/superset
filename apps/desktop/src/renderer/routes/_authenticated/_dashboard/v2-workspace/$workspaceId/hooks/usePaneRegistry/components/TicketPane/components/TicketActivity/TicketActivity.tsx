import { Trans, useLingui } from "@lingui/react/macro";
import { formatDateTime, formatRelativeTime } from "@superset/i18n/format";
import type { TicketDetail } from "../../types";
import { TicketHtml } from "../TicketHtml";
import { TicketPersonLabel } from "../TicketPersonLabel";

const LONGEST_SHOWN_VALUE = 80;

function Time({ value }: { value: string }) {
	const date = new Date(value);
	return (
		<time
			dateTime={value}
			title={formatDateTime(date)}
			className="shrink-0 text-muted-foreground"
		>
			{formatRelativeTime(date)}
		</time>
	);
}

/** Comments and field changes on one line of time, oldest first. */
export function TicketActivity({ ticket }: { ticket: TicketDetail }) {
	const { t } = useLingui();
	const unknown = t({ message: "Someone" });
	const items = [
		...(ticket.comments ?? []).map((comment) => ({
			id: comment.id,
			createdAt: comment.createdAt,
			content: (
				<article className="min-w-0 rounded-md border border-border/60 bg-muted/20 px-3 py-2">
					<header className="mb-1.5 flex items-center gap-2 text-xs">
						{comment.author ? (
							<TicketPersonLabel person={comment.author} />
						) : (
							unknown
						)}
						<Time value={comment.createdAt} />
					</header>
					<TicketHtml html={comment.html} />
				</article>
			),
		})),
		...(ticket.activity ?? [])
			.filter((entry) => entry.field !== "comment")
			.map((entry) => {
				const actor = entry.actor?.name || unknown;
				const field = entry.field?.replaceAll("_", " ");
				const value = entry.newValue || entry.oldValue;
				const showsValue =
					entry.field !== "description" &&
					value &&
					value.length <= LONGEST_SHOWN_VALUE;
				return {
					id: entry.id,
					createdAt: entry.createdAt,
					content: (
						<p className="flex min-w-0 items-center gap-2 px-3 text-xs text-muted-foreground">
							<span className="min-w-0 truncate">
								{!field ? (
									<Trans>{actor} created the ticket</Trans>
								) : !showsValue ? (
									<Trans>
										{actor} changed {field}
									</Trans>
								) : entry.newValue ? (
									<Trans>
										{actor} set {field} to {value}
									</Trans>
								) : (
									<Trans>
										{actor} removed {value} from {field}
									</Trans>
								)}
							</span>
							<Time value={entry.createdAt} />
						</p>
					),
				};
			}),
	].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

	return (
		<section className="mt-8 min-w-0">
			<h2 className="flex h-10 items-center text-sm font-medium">
				<Trans>Activity</Trans>
			</h2>
			{(ticket.comments === null || ticket.activity === null) && (
				<p className="pb-3 text-xs text-destructive">
					<Trans>Some of the activity could not be loaded.</Trans>
				</p>
			)}
			<ol className="flex flex-col gap-2.5">
				{items.map((item) => (
					<li key={item.id}>{item.content}</li>
				))}
			</ol>
		</section>
	);
}
