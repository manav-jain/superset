export type TicketStateGroup =
	| "backlog"
	| "unstarted"
	| "started"
	| "completed"
	| "cancelled"
	| "triage";

export type TicketPriority = "urgent" | "high" | "medium" | "low" | "none";

export interface TicketPerson {
	name: string;
	avatarUrl: string | null;
}

export interface TicketSummary {
	identifier: string;
	title: string;
	url: string;
	priority: TicketPriority;
	state: { name: string; group: TicketStateGroup; color: string | null };
	assignees: TicketPerson[];
	updatedAt: string;
	/** Set while the ticket is in its project's intake queue. */
	intake?: { status: IntakeStatus; snoozedTill: string | null };
}

export const INTAKE_STATUSES = {
	"-2": "pending",
	"-1": "declined",
	"0": "snoozed",
	"1": "accepted",
	"2": "duplicate",
} as const;
export type IntakeStatus =
	(typeof INTAKE_STATUSES)[keyof typeof INTAKE_STATUSES];

/** A null list is one the tracker would not give us, as opposed to an empty one. */
export interface TicketDetail extends TicketSummary {
	descriptionHtml: string;
	labels: { name: string; color: string | null }[];
	createdBy: TicketPerson | null;
	createdAt: string;
	startDate: string | null;
	targetDate: string | null;
	completedAt: string | null;
	parent: { identifier: string; title: string; url: string } | null;
	links: { id: string; title: string; url: string }[] | null;
	attachments: { id: string; name: string }[] | null;
	comments:
		| {
				id: string;
				author: TicketPerson | null;
				html: string;
				createdAt: string;
		  }[]
		| null;
	activity:
		| {
				id: string;
				actor: TicketPerson | null;
				field: string | null;
				oldValue: string | null;
				newValue: string | null;
				createdAt: string;
		  }[]
		| null;
}
