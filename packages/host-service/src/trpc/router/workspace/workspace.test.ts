import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "../../../db/schema";
import { TerminalAgentStore } from "../../../terminal-agents";
import type { HostServiceContext } from "../../../types";
import { workspaceRouter } from "./workspace";

const MIGRATIONS_FOLDER = resolve(import.meta.dir, "../../../../drizzle");
const WORKSPACE = "1f0e8c7e-1234-4abc-8def-0123456789a1";

function createCaller() {
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
	db.insert(schema.workspaces)
		.values({ id: WORKSPACE, worktreePath: "/tmp/w", branch: "b" })
		.run();
	const terminalAgentStore = new TerminalAgentStore();
	const ctx = {
		db,
		terminalAgentStore,
		isAuthenticated: true,
		organizationId: "org",
		userId: null,
		eventBus: {
			broadcastWorkspaceChanged: () => {},
		},
	} as unknown as HostServiceContext;
	return {
		caller: workspaceRouter.createCaller(ctx),
		terminalAgentStore,
	};
}

describe("workspace.update name", () => {
	it("queues the new name for the workspace's Claude session, not an unchanged one", async () => {
		const { caller, terminalAgentStore } = createCaller();
		terminalAgentStore.recordEvent({
			terminalId: "t1",
			workspaceId: WORKSPACE,
			eventType: "Attached",
			agentId: "claude",
			occurredAt: 1,
		});

		await caller.update({ id: WORKSPACE, name: "New name" });
		expect(terminalAgentStore.takeSessionTitle("t1")).toBe("New name");

		await caller.update({ id: WORKSPACE, name: "New name" });
		await caller.update({ id: WORKSPACE, taskId: null });
		expect(terminalAgentStore.takeSessionTitle("t1")).toBeUndefined();
	});
});
