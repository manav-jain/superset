import { describe, expect, it } from "bun:test";
import {
	findTicketRefsInText,
	findTicketRefsInTranscript,
} from "./ticket-refs";

const KEYS = new Set(["BACKEND", "IOS"]);
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";

describe("findTicketRefsInText", () => {
	it("takes known project ids and tracker URLs, each once", () => {
		expect(
			findTicketRefsInText(
				`Fix BACKEND-12 (https://t.co/acme/browse/BACKEND-12/), not UTF-8 or XBACKEND-3. https://t.co/acme/projects/${PROJECT}/issues/${ITEM}`,
				KEYS,
			),
		).toEqual([
			{ identifier: "BACKEND-12" },
			{ projectId: PROJECT, workItemId: ITEM },
		]);
	});

	it("reads lowercase ids only when asked to", () => {
		expect(findTicketRefsInText("works on ios-17", KEYS)).toEqual([]);
		expect(
			findTicketRefsInText("fix/backend-34-crash", KEYS, {
				anyCase: true,
			}),
		).toEqual([{ identifier: "BACKEND-34" }]);
	});
});

describe("findTicketRefsInTranscript", () => {
	const line = (type: string, content: unknown, extra = {}) =>
		JSON.stringify({ type, message: { content }, ...extra });
	const toolUse = (id: string, tool: string, action: string) =>
		line("assistant", [
			{ type: "tool_use", id, name: `mcp__plane__${tool}`, input: { action } },
		]);
	const toolResult = (id: string, result: unknown, is_error = false) =>
		line("user", [
			{
				type: "tool_result",
				tool_use_id: id,
				is_error,
				content: [{ type: "text", text: JSON.stringify({ result }) }],
			},
		]);

	it("takes tickets the agent wrote to, across chunks, not ones it read", () => {
		const pending = new Set<string>();
		expect(
			findTicketRefsInTranscript(
				[
					toolUse("a", "workitem", "create"),
					toolUse("b", "workitem_comment", "create"),
					toolUse("c", "workitem", "retrieve_by_identifier"),
					toolUse("d", "workitem", "update"),
					toolResult("c", { project: PROJECT, sequence_id: 99 }),
				],
				KEYS,
				pending,
			),
		).toEqual([]);
		expect(
			findTicketRefsInTranscript(
				[
					toolResult("a", { project: PROJECT, sequence_id: 7 }),
					toolResult("b", { project: PROJECT, issue: ITEM }),
					toolResult("d", { project: PROJECT, sequence_id: 8 }, true),
				],
				KEYS,
				pending,
			),
		).toEqual([
			{ projectId: PROJECT, sequenceId: 7 },
			{ projectId: PROJECT, workItemId: ITEM },
		]);
	});

	it("takes tickets the user names, not ones in injected text or the agent's", () => {
		expect(
			findTicketRefsInTranscript(
				[
					line("user", "work on BACKEND-1"),
					line("user", [{ type: "text", text: "and IOS-2" }]),
					line("user", "BACKEND-3", { isMeta: true }),
					line("user", "BACKEND-4", { isCompactSummary: true }),
					line("user", "<task-notification>BACKEND-5</task-notification>"),
					line("assistant", [{ type: "text", text: "see BACKEND-6" }]),
				],
				KEYS,
				new Set(),
			),
		).toEqual([{ identifier: "BACKEND-1" }, { identifier: "IOS-2" }]);
	});
});
