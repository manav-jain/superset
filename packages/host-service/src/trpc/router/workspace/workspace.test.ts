import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "../../../db/schema";
import type { WorkspaceChangedMessage } from "../../../events/types";
import { TerminalAgentStore } from "../../../terminal-agents";
import type { HostServiceContext } from "../../../types";
import { workspaceRouter } from "./workspace";

const MIGRATIONS_FOLDER = resolve(import.meta.dir, "../../../../drizzle");
const MASTER = "1f0e8c7e-1234-4abc-8def-0123456789a1";
const WORKER = "1f0e8c7e-1234-4abc-8def-0123456789a2";

function createCaller() {
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
	for (const id of [MASTER, WORKER]) {
		db.insert(schema.workspaces)
			.values({ id, worktreePath: `/tmp/${id}`, branch: id, type: "session" })
			.run();
	}
	const messages: Omit<WorkspaceChangedMessage, "type">[] = [];
	const terminalAgentStore = new TerminalAgentStore();
	const ctx = {
		db,
		terminalAgentStore,
		isAuthenticated: true,
		organizationId: "org",
		userId: null,
		eventBus: {
			broadcastWorkspaceChanged: (message: (typeof messages)[number]) =>
				messages.push(message),
		},
	} as unknown as HostServiceContext;
	return {
		caller: workspaceRouter.createCaller(ctx),
		messages,
		terminalAgentStore,
	};
}

describe("workspace.update parentWorkspaceId", () => {
	it("nests a worker, lists and broadcasts the link, and rejects a cycle", async () => {
		const { caller, messages } = createCaller();

		await caller.update({ id: WORKER, parentWorkspaceId: MASTER });
		expect(messages.at(-1)?.workspace?.parentWorkspaceId).toBe(MASTER);
		const listed = await caller.list();
		expect(listed.find((row) => row.id === WORKER)?.parentWorkspaceId).toBe(
			MASTER,
		);

		await expect(
			caller.update({ id: MASTER, parentWorkspaceId: WORKER }),
		).rejects.toThrow("cannot be nested under itself or its own child");

		await caller.update({ id: WORKER, parentWorkspaceId: null });
		expect(messages.at(-1)?.workspace?.parentWorkspaceId).toBeNull();
	});
});

describe("workspace.update name", () => {
	it("queues the new name for the workspace's Claude session, not an unchanged one", async () => {
		const { caller, terminalAgentStore } = createCaller();
		terminalAgentStore.recordEvent({
			terminalId: "t1",
			workspaceId: MASTER,
			eventType: "Attached",
			agentId: "claude",
			occurredAt: 1,
		});

		await caller.update({ id: MASTER, name: "New name" });
		expect(terminalAgentStore.takeSessionTitle("t1")).toBe("New name");

		await caller.update({ id: MASTER, name: "New name" });
		await caller.update({ id: MASTER, taskId: null });
		expect(terminalAgentStore.takeSessionTitle("t1")).toBeUndefined();
	});
});

describe("workspace checklist", () => {
	it("replaces the list and refuses a write based on a stale read", async () => {
		const { caller } = createCaller();
		expect(await caller.checklist({ id: MASTER })).toEqual({
			items: [],
			updatedAt: null,
		});

		const items = [
			{ text: "Ship", done: false, children: [{ text: "Merge", done: true }] },
		];
		const saved = await caller.setChecklist({ id: MASTER, items });
		expect(await caller.checklist({ id: MASTER })).toEqual(saved);

		await expect(
			caller.setChecklist({ id: MASTER, items: [], baseUpdatedAt: null }),
		).rejects.toThrow("changed since it was read");
		await caller.setChecklist({
			id: MASTER,
			items: [],
			baseUpdatedAt: saved.updatedAt,
		});
		expect((await caller.checklist({ id: MASTER })).items).toEqual([]);
	});
});
