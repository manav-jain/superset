import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { formatDateTime } from "@superset/i18n/format";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { Input } from "@superset/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { toast } from "@superset/ui/sonner";
import { workspaceTrpc } from "@superset/workspace-client";
import { useState } from "react";
import type { TicketDetail } from "../../types";

type Intake = NonNullable<TicketDetail["intake"]>;

function daysFromNow(days: number): string {
	const date = new Date();
	date.setDate(date.getDate() + days);
	date.setHours(9, 0, 0, 0);
	return date.toISOString();
}

/** Triage for a ticket still in its project's intake queue. */
export function TicketIntakeBar({
	identifier,
	intake,
}: {
	identifier: string;
	intake: Intake;
}) {
	const { t } = useLingui();
	const utils = workspaceTrpc.useUtils();
	const [duplicateOf, setDuplicateOf] = useState("");
	const triage = workspaceTrpc.tickets.triage.useMutation({
		onSuccess: () => {
			setDuplicateOf("");
			void utils.tickets.get.invalidate({ identifier });
			void utils.tickets.listByWorkspaces.invalidate();
		},
		onError: (error) => toast.error(errorMessage(error)),
	});
	const decide = (decision: Parameters<typeof triage.mutate>[0]["decision"]) =>
		triage.mutate({ identifier, decision });

	const statusText = {
		pending: t({ message: "In intake, waiting for triage" }),
		snoozed: intake.snoozedTill
			? t({
					message: `Snoozed until ${formatDateTime(new Date(intake.snoozedTill))}`,
				})
			: t({ message: "Snoozed" }),
		declined: t({ message: "Declined in intake" }),
		duplicate: t({ message: "Marked as a duplicate in intake" }),
		accepted: t({ message: "Accepted" }),
	}[intake.status];

	return (
		<div className="mb-4 flex flex-wrap items-center gap-1.5 rounded-md border bg-muted/30 px-3 py-2 text-xs">
			<span className="mr-auto text-muted-foreground">{statusText}</span>
			<Button
				size="xs"
				disabled={triage.isPending}
				onClick={() => decide({ status: "accepted" })}
			>
				<Trans>Accept</Trans>
			</Button>
			{intake.status !== "declined" && (
				<Button
					size="xs"
					variant="outline"
					disabled={triage.isPending}
					onClick={() => decide({ status: "declined" })}
				>
					<Trans>Decline</Trans>
				</Button>
			)}
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button size="xs" variant="outline" disabled={triage.isPending}>
						<Trans>Snooze</Trans>
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem
						onSelect={() =>
							decide({ status: "snoozed", snoozedTill: daysFromNow(1) })
						}
					>
						<Trans>Until tomorrow</Trans>
					</DropdownMenuItem>
					<DropdownMenuItem
						onSelect={() =>
							decide({ status: "snoozed", snoozedTill: daysFromNow(7) })
						}
					>
						<Trans>For a week</Trans>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<Popover>
				<PopoverTrigger asChild>
					<Button size="xs" variant="outline" disabled={triage.isPending}>
						<Trans>Duplicate</Trans>
					</Button>
				</PopoverTrigger>
				<PopoverContent align="end" className="w-64 p-2">
					<form
						className="flex gap-1.5"
						onSubmit={(event) => {
							event.preventDefault();
							const target = duplicateOf.trim().toUpperCase();
							if (target) decide({ status: "duplicate", duplicateOf: target });
						}}
					>
						<Input
							autoFocus
							value={duplicateOf}
							onChange={(event) => setDuplicateOf(event.target.value)}
							placeholder={t({ message: "Duplicate of, e.g. BACKEND-12" })}
							className="h-7 text-xs"
						/>
						<Button size="xs" type="submit" disabled={triage.isPending}>
							<Trans>Mark</Trans>
						</Button>
					</form>
				</PopoverContent>
			</Popover>
			{intake.status !== "pending" && (
				<Button
					size="xs"
					variant="ghost"
					disabled={triage.isPending}
					onClick={() => decide({ status: "pending" })}
				>
					<Trans>Back to pending</Trans>
				</Button>
			)}
		</div>
	);
}
