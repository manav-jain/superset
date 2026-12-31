import { expect, test } from "bun:test";
import {
	canForkTerminalIntoChat,
	forkTerminalIntoChat,
} from "./forkTerminalIntoChat";

function fakeTransport(forked: { sessionId: string } | null) {
	const calls: Array<{ name: string; input: Record<string, unknown> }> = [];
	const record =
		<Result>(name: string, result: Result) =>
		async (input: Record<string, unknown>) => {
			calls.push({ name, input });
			return result;
		};
	return {
		calls,
		transport: {
			createSession: record("createSession", { sessionId: "loader" }),
			forkSession: record("forkSession", forked),
			closeSession: record("closeSession", { ok: true }),
		} as never,
	};
}

let counter = 0;
const newId = () => `id-${++counter}`;

test("forks the terminal's session into a new chat and closes the loader", async () => {
	const { calls, transport } = fakeTransport({ sessionId: "forked" });
	const sessionId = await forkTerminalIntoChat({
		transport,
		workspaceId: "ws",
		agentId: "claude",
		agentSessionId: "claude-session",
		newId,
	});
	expect(sessionId).toBe("forked");
	expect(calls.map((call) => call.name)).toEqual([
		"createSession",
		"forkSession",
		"closeSession",
	]);
	expect(calls[0]?.input.resume).toEqual({
		harnessSessionId: "claude-session",
	});
	expect(calls[1]?.input.sessionId).toBe("loader");
	expect(calls[2]?.input.sessionId).toBe("loader");
});

test("returns null and still closes the loader when the agent cannot fork", async () => {
	const { calls, transport } = fakeTransport(null);
	const sessionId = await forkTerminalIntoChat({
		transport,
		workspaceId: "ws",
		agentId: "claude",
		agentSessionId: "claude-session",
		newId,
	});
	expect(sessionId).toBeNull();
	expect(calls.at(-1)?.name).toBe("closeSession");
});

test("only a running agent with a chat harness can fork", () => {
	expect(
		canForkTerminalIntoChat({ agentId: "claude", agentSessionId: "s" }),
	).toBe(true);
	expect(
		canForkTerminalIntoChat({ agentId: "claude", agentSessionId: null }),
	).toBe(false);
	expect(
		canForkTerminalIntoChat({ agentId: "codex", agentSessionId: "s" }),
	).toBe(false);
	expect(canForkTerminalIntoChat({ agentId: null, agentSessionId: "s" })).toBe(
		false,
	);
});
