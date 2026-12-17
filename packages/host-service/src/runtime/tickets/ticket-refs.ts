/** A ticket by its readable id (`BACKEND-12`), or by the ids tracker URLs and API results carry. */
export type TicketRef =
	| { identifier: string }
	| { projectId: string; sequenceId: number }
	| { projectId: string; workItemId: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const IDENTIFIER =
	/(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9]{0,11})-(\d{1,7})(?![A-Za-z0-9])/g;
const WORK_ITEM_URL = new RegExp(
	`/projects/(${UUID})/(?:issues|work-items)/(${UUID})`,
	"gi",
);

/** Ids in free text. Only uppercase ones count unless `anyCase`: "ios-17" in prose is a version, in a branch a ticket. */
export function findTicketRefsInText(
	text: string,
	projectKeys: ReadonlySet<string>,
	{ anyCase = false }: { anyCase?: boolean } = {},
): TicketRef[] {
	const refs = new Map<string, TicketRef>();
	for (const [, key = "", number = ""] of text.matchAll(IDENTIFIER)) {
		if (!projectKeys.has(anyCase ? key.toUpperCase() : key)) continue;
		const identifier = `${key.toUpperCase()}-${Number(number)}`;
		refs.set(identifier, { identifier });
	}
	for (const [, projectId = "", workItemId = ""] of text.matchAll(
		WORK_ITEM_URL,
	)) {
		refs.set(workItemId, { projectId, workItemId });
	}
	return [...refs.values()];
}

const TICKET_TOOL = /^mcp__.*plane.*__workitem(?:_comment|_link)?$/i;
const WRITE_ACTIONS = new Set([
	"create",
	"update",
	"manage_assignee",
	"manage_label",
]);
const INJECTED_PROMPT = /^\s*<(?:task-notification|local-command-)/;

function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((part) => (part?.type === "text" ? String(part.text) : ""))
		.join("\n");
}

function refFromToolResult(content: unknown): TicketRef | null {
	try {
		const result = JSON.parse(textOf(content))?.result;
		const projectId = result?.project?.id ?? result?.project;
		if (typeof projectId !== "string") return null;
		if (typeof result.sequence_id === "number")
			return { projectId, sequenceId: result.sequence_id };
		return typeof result.issue === "string"
			? { projectId, workItemId: result.issue }
			: null;
	} catch {
		return null;
	}
}

/**
 * Tickets a Claude Code session is about, from its transcript lines (JSONL):
 * those the user's prompts name, and those the agent created, changed or
 * commented on. Tickets it only searched or read do not count.
 * `pendingToolUseIds` carries calls whose result is in a later chunk.
 */
export function findTicketRefsInTranscript(
	lines: string[],
	projectKeys: ReadonlySet<string>,
	pendingToolUseIds: Set<string>,
): TicketRef[] {
	const refs: TicketRef[] = [];
	for (const line of lines) {
		const isToolResult = line.includes('"tool_result"');
		const mayMatter = isToolResult
			? pendingToolUseIds.size > 0
			: line.includes('"type":"user"') || /"mcp__[^"]*plane/i.test(line);
		if (!mayMatter) continue;
		let entry: {
			type?: string;
			isMeta?: boolean;
			isCompactSummary?: boolean;
			message?: { content?: unknown };
		};
		try {
			entry = JSON.parse(line);
		} catch {
			continue;
		}
		const content = entry.message?.content;
		if (Array.isArray(content)) {
			for (const block of content) {
				if (block?.type === "tool_use") {
					if (
						TICKET_TOOL.test(block.name) &&
						WRITE_ACTIONS.has(block.input?.action)
					) {
						pendingToolUseIds.add(block.id);
					}
				} else if (
					block?.type === "tool_result" &&
					pendingToolUseIds.delete(block.tool_use_id)
				) {
					const ref = block.is_error ? null : refFromToolResult(block.content);
					if (ref) refs.push(ref);
				}
			}
		}
		if (entry.type !== "user" || entry.isMeta || entry.isCompactSummary)
			continue;
		const prompt = textOf(content);
		if (!INJECTED_PROMPT.test(prompt))
			refs.push(...findTicketRefsInText(prompt, projectKeys));
	}
	return refs;
}
