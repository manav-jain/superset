export type TicketStateGroup =
	| "backlog"
	| "unstarted"
	| "started"
	| "completed"
	| "cancelled";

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
}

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
