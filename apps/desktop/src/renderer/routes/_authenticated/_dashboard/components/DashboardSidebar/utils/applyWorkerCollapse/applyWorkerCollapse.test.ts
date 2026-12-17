import { describe, expect, it } from "bun:test";
import type { DashboardSidebarProjectChild } from "../../types";
import { getProjectChildrenWorkspaces } from "../projectChildren";
import { makeSection, makeWorkspace } from "../testProjectFixtures";
import { applyWorkerCollapse } from "./applyWorkerCollapse";

const row = (id: string, parentWorkspaceId: string | null = null) =>
	makeWorkspace({ id, name: id, parentWorkspaceId });
const top = (
	id: string,
	parentWorkspaceId?: string,
): DashboardSidebarProjectChild => ({
	type: "workspace",
	workspace: row(id, parentWorkspaceId),
});
const hidden = (children: DashboardSidebarProjectChild[]) =>
	getProjectChildrenWorkspaces(children)
		.filter((workspace) => workspace.isHiddenUnderMaster)
		.map((workspace) => workspace.id);

const lane = [
	top("master"),
	top("worker-1", "master"),
	top("sub-worker", "worker-1"),
	top("worker-2", "master"),
	top("other"),
];

describe("applyWorkerCollapse", () => {
	it("lists every worker under its master and hides none by default", () => {
		const children = applyWorkerCollapse(lane, [], null);
		const [master, worker1, , , other] = getProjectChildrenWorkspaces(children);
		expect(master?.workers).toEqual({
			ids: ["worker-1", "sub-worker", "worker-2"],
			isCollapsed: false,
		});
		expect(worker1?.workers?.ids).toEqual(["sub-worker"]);
		expect(other?.workers).toBeUndefined();
		expect(hidden(children)).toEqual([]);
	});

	it("hides workers of workers with a collapsed master, and only them", () => {
		expect(hidden(applyWorkerCollapse(lane, ["master"], null))).toEqual([
			"worker-1",
			"sub-worker",
			"worker-2",
		]);
		expect(hidden(applyWorkerCollapse(lane, ["worker-1"], null))).toEqual([
			"sub-worker",
		]);
	});

	it("keeps the open worker visible", () => {
		expect(hidden(applyWorkerCollapse(lane, ["master"], "worker-2"))).toEqual([
			"worker-1",
			"sub-worker",
		]);
	});

	it("shows a worker whose collapsed master was filtered out", () => {
		const filtered = lane.slice(1);
		expect(hidden(applyWorkerCollapse(filtered, ["master"], null))).toEqual([]);
	});

	it("works inside a folder", () => {
		const children = applyWorkerCollapse(
			[
				{
					type: "section",
					section: makeSection({
						id: "folder",
						name: "folder",
						workspaces: [row("master"), row("worker-1", "master")],
					}),
				},
			],
			["master"],
			null,
		);
		expect(hidden(children)).toEqual(["worker-1"]);
	});

	it("returns a lane without workers as is", () => {
		const plain = [top("a"), top("b")];
		expect(applyWorkerCollapse(plain, ["a"], null)).toBe(plain);
	});
});
