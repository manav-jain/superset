export interface SidebarTicketCandidate {
	identifier: string;
	title: string;
	url: string;
	source: "branch" | "session" | "manual";
}

export interface SidebarTicket {
	identifier: string;
	shortId: string;
	title: string;
	url: string;
}

const SOURCE_RANK = { branch: 0, manual: 1, session: 2 } as const;

const SHORT_PREFIX_MAX = 3;

/** `BACKEND-1191` → `B-1191`, `FRONTEND-42` → `F-42`; a short prefix stays whole (`UH-12`). */
export function shortTicketId(identifier: string): string {
	const [prefix = "", number = ""] = identifier.split("-");
	const short = prefix.length <= SHORT_PREFIX_MAX ? prefix : prefix.charAt(0);
	return `${short}-${number}`;
}

/** The workspace's own ticket: the one its branch or PR names, then one linked by hand, then one a session mentioned. */
export function pickSidebarTicket(
	tickets: SidebarTicketCandidate[],
): SidebarTicket | null {
	const [best] = [...tickets].sort(
		(a, b) => SOURCE_RANK[a.source] - SOURCE_RANK[b.source],
	);
	if (!best) return null;
	return {
		identifier: best.identifier,
		shortId: shortTicketId(best.identifier),
		title: best.title,
		url: best.url,
	};
}
