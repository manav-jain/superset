import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { TicketRuntimeManager } from "./tickets";

const PROJECT = { id: "p1", identifier: "BACKEND" };
const servers: { stop: () => void }[] = [];
afterEach(() => {
	for (const server of servers.splice(0)) server.stop();
});

function setup({ branch = "main" }: { branch?: string } = {}) {
	const requests: string[] = [];
	const item = (sequence: number) => ({
		id: `item-${sequence}`,
		sequence_id: sequence,
		name: `Ticket ${sequence}`,
		description_html: "<p>Body</p>",
		priority: "high",
		state: { name: "In Progress", group: "started", color: "#F59E0B" },
		project: PROJECT,
		assignees: [],
		labels: [],
		parent: null,
		created_by: "u1",
		created_at: "2026-01-01T00:00:00Z",
		updated_at: "2026-01-01T00:00:00Z",
		start_date: null,
		target_date: null,
		completed_at: null,
	});
	const intake = {
		issue: "item-150",
		status: -2,
		snoozed_till: null,
		issue_detail: {
			...item(150),
			project: PROJECT.id,
			assignees: ["u1"],
			labels: ["l1"],
			state: { name: "Triage", group: "triage", color: null },
		},
	};
	const patches: unknown[] = [];
	const server = Bun.serve({
		port: 0,
		async fetch(request) {
			const path = new URL(request.url).pathname.replace(
				"/api/v1/workspaces/acme/",
				"",
			);
			requests.push(`${request.method} ${path}`);
			if (path === "projects/") return Response.json({ results: [PROJECT] });
			if (path === "members/")
				return Response.json([{ id: "u1", first_name: "Ada" }]);
			const ticket = path.match(/^work-items\/BACKEND-(\d+)\/$/);
			if (ticket && Number(ticket[1]) < 100)
				return Response.json(item(Number(ticket[1])));
			if (path.endsWith("/comments/"))
				return Response.json({
					results: [
						{
							id: "c1",
							actor: "u1",
							comment_html: "<p>Hi</p>",
							created_at: "2026-01-02T00:00:00Z",
						},
					],
				});
			if (path.endsWith("/links/")) return Response.json({ results: [] });
			if (path === "projects/p1/intake-issues/")
				return Response.json({ results: [intake] });
			if (path === "projects/p1/intake-issues/item-150/") {
				if (request.method === "PATCH") {
					const body = await request.json();
					patches.push(body);
					intake.status = body.status;
				}
				return Response.json(intake);
			}
			return new Response("{}", { status: 404 });
		},
	});
	servers.push(server);
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	migrate(db, {
		migrationsFolder: resolve(import.meta.dir, "../../../drizzle"),
	});
	db.insert(schema.workspaces)
		.values({ id: "w1", worktreePath: "/tmp/w1", branch, type: "session" })
		.run();
	const manager = new TicketRuntimeManager(
		db as unknown as HostDb,
		async () => ({
			baseUrl: `http://localhost:${server.port}`,
			workspaceSlug: "acme",
			apiKey: "k",
		}),
	);
	const list = async () =>
		(await manager.listByWorkspaces(["w1"])).workspaces[0]?.tickets ?? [];
	const synced = async () => {
		await list();
		// @ts-expect-error the sync behind a list is private
		await manager.background;
		return list();
	};
	return { manager, list, synced, requests, patches };
}

describe("TicketRuntimeManager", () => {
	it("links the branch's ticket, and keeps it unlinked until the user links it again", async () => {
		const { manager, list, synced } = setup({ branch: "fix/backend-12-crash" });
		expect(await synced()).toMatchObject([
			{ identifier: "BACKEND-12", title: "Ticket 12", source: "branch" },
		]);

		manager.unlinkTicket("w1", "BACKEND-12");
		expect(await synced()).toEqual([]);

		await manager.linkTicket("w1", "backend-12");
		expect(await list()).toHaveLength(1);
	});

	it("asks the tracker once for an id that does not exist", async () => {
		const { synced, requests } = setup({ branch: "backend-404" });
		await synced();
		await synced();
		expect(
			requests.filter((request) => request.includes("BACKEND-404")),
		).toHaveLength(1);
	});

	it("finds a ticket still in intake, and triages it", async () => {
		const { manager, patches } = setup();
		expect(await manager.getTicket("BACKEND-150")).toMatchObject({
			identifier: "BACKEND-150",
			state: { group: "triage" },
			assignees: [{ name: "Ada" }],
			intake: { status: "pending" },
		});
		await manager.triageTicket("BACKEND-150", { status: "accepted" });
		expect(patches).toEqual([{ status: 1 }]);
		expect(await manager.getTicket("BACKEND-150")).toMatchObject({
			intake: { status: "accepted" },
		});
	});

	it("shows a ticket when part of it cannot be loaded, and only ever reads", async () => {
		const { manager, requests } = setup();
		expect(await manager.getTicket("BACKEND-7")).toMatchObject({
			identifier: "BACKEND-7",
			createdBy: { name: "Ada" },
			comments: [{ author: { name: "Ada" }, html: "<p>Hi</p>" }],
			links: [],
			activity: null,
		});
		expect(requests.every((request) => request.startsWith("GET "))).toBe(true);
	});
});
