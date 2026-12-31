import type { ChatTransport } from "@superset/chat/client";
import { acpHarnessForPreset } from "@superset/chat/core";

/** Agents whose ACP adapter refuses to load a session while their CLI holds it open. */
const LOCKED_WHILE_CLI_RUNS = new Set(["codex"]);

export function canForkTerminalIntoChat(row: {
	agentId: string | null;
	agentSessionId: string | null;
}): boolean {
	return (
		!!row.agentSessionId &&
		!!row.agentId &&
		!LOCKED_WHILE_CLI_RUNS.has(row.agentId) &&
		!!acpHarnessForPreset(row.agentId)
	);
}

/**
 * Loads a terminal agent's session into a hidden chat and forks it there.
 * The terminal keeps its own session, so the CLI and the chat never write to
 * one conversation. Returns the new chat's session id, or null when the agent
 * cannot fork.
 */
export async function forkTerminalIntoChat({
	transport,
	workspaceId,
	agentId,
	agentSessionId,
	newId,
}: {
	transport: Pick<
		ChatTransport,
		"createSession" | "forkSession" | "closeSession"
	>;
	workspaceId: string;
	agentId: string;
	agentSessionId: string;
	newId: () => string;
}): Promise<string | null> {
	const harness = acpHarnessForPreset(agentId);
	if (!harness) return null;
	// Its own terminal id: the CLI's would rebind that terminal's agent.
	const loader = await transport.createSession({
		commandId: newId(),
		workspaceId,
		harness,
		terminalId: newId(),
		resume: { harnessSessionId: agentSessionId },
	});
	try {
		const forked = await transport.forkSession({
			commandId: newId(),
			sessionId: loader.sessionId,
			workspaceId,
			terminalId: newId(),
		});
		return forked?.sessionId ?? null;
	} finally {
		void transport
			.closeSession({ sessionId: loader.sessionId })
			.catch(() => undefined);
	}
}
