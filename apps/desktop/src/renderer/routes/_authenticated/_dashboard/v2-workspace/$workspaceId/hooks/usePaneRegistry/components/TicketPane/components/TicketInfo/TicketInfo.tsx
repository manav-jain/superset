import { Trans, useLingui } from "@lingui/react/macro";
import { formatDate, formatDateTime } from "@superset/i18n/format";
import type { ReactNode } from "react";
import { PriorityIcon } from "renderer/routes/_authenticated/_dashboard/tasks/components/TasksView/components/shared/PriorityIcon";
import { usePriorityLabels } from "renderer/routes/_authenticated/_dashboard/tasks/hooks/usePriorityLabels";
import type { TicketPaneData } from "../../../../../../types";
import { TicketStateIcon } from "../../../TicketStateIcon";
import type { TicketDetail } from "../../types";
import { TicketPersonLabel } from "../TicketPersonLabel";

interface TicketInfoProps {
	ticket: TicketDetail;
	onOpenTicket: (ticket: TicketPaneData) => void;
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
	return (
		<div className="flex items-start gap-3 py-1 text-xs">
			<dt className="flex h-6 w-24 shrink-0 items-center text-muted-foreground">
				{label}
			</dt>
			<dd className="flex min-h-6 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
				{children}
			</dd>
		</div>
	);
}

export function TicketInfo({ ticket, onOpenTicket }: TicketInfoProps) {
	const { t } = useLingui();
	const priorityLabels = usePriorityLabels();
	const { parent } = ticket;
	return (
		<dl>
			<Row label={<Trans>Status</Trans>}>
				<span className="flex items-center gap-1.5">
					<TicketStateIcon state={ticket.state} />
					{ticket.state.name}
				</span>
			</Row>
			<Row label={<Trans>Priority</Trans>}>
				<span className="flex items-center gap-1.5">
					<PriorityIcon
						priority={ticket.priority}
						statusType={ticket.state.group}
						className="size-3.5"
					/>
					{priorityLabels[ticket.priority]}
				</span>
			</Row>
			<Row label={<Trans>Assignees</Trans>}>
				{ticket.assignees.length > 0 ? (
					ticket.assignees.map((person) => (
						<TicketPersonLabel key={person.name} person={person} />
					))
				) : (
					<span className="text-muted-foreground">
						<Trans>Unassigned</Trans>
					</span>
				)}
			</Row>
			{ticket.labels.length > 0 && (
				<Row label={<Trans>Labels</Trans>}>
					{ticket.labels.map((label) => (
						<span key={label.name} className="flex items-center gap-1.5">
							<span
								className="size-2 rounded-full bg-muted-foreground/50"
								style={
									label.color ? { backgroundColor: label.color } : undefined
								}
							/>
							{label.name}
						</span>
					))}
				</Row>
			)}
			{parent && (
				<Row label={<Trans>Parent</Trans>}>
					<button
						type="button"
						onClick={() =>
							onOpenTicket({ identifier: parent.identifier, url: parent.url })
						}
						className="min-w-0 truncate text-left hover:underline"
						title={parent.title}
					>
						<span className="font-mono text-muted-foreground">
							{parent.identifier}
						</span>{" "}
						{parent.title}
					</button>
				</Row>
			)}
			{ticket.startDate && (
				<Row label={<Trans>Start date</Trans>}>
					{formatDate(new Date(ticket.startDate))}
				</Row>
			)}
			{ticket.targetDate && (
				<Row label={<Trans>Due date</Trans>}>
					{formatDate(new Date(ticket.targetDate))}
				</Row>
			)}
			<Row label={<Trans>Created</Trans>}>
				{ticket.createdBy && <TicketPersonLabel person={ticket.createdBy} />}
				<span>{formatDateTime(new Date(ticket.createdAt))}</span>
			</Row>
			<Row label={<Trans>Updated</Trans>}>
				{formatDateTime(new Date(ticket.updatedAt))}
			</Row>
			{ticket.completedAt && (
				<Row label={<Trans>Completed</Trans>}>
					{formatDateTime(new Date(ticket.completedAt))}
				</Row>
			)}
			{ticket.links === null ? (
				<Row label={<Trans>Links</Trans>}>
					<span className="text-destructive">
						{t({ message: "Could not load" })}
					</span>
				</Row>
			) : ticket.links.length > 0 ? (
				<Row label={<Trans>Links</Trans>}>
					{ticket.links.map((link) => (
						<a
							key={link.id}
							href={link.url}
							target="_blank"
							rel="noopener noreferrer"
							title={link.url}
							className="w-full truncate hover:underline"
						>
							{link.title}
						</a>
					))}
				</Row>
			) : null}
			{ticket.attachments && ticket.attachments.length > 0 && (
				<Row label={<Trans>Attachments</Trans>}>
					{ticket.attachments.map((attachment) => (
						<a
							key={attachment.id}
							href={ticket.url}
							target="_blank"
							rel="noopener noreferrer"
							className="w-full truncate hover:underline"
						>
							{attachment.name}
						</a>
					))}
				</Row>
			)}
		</dl>
	);
}
