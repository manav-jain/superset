import { expect, test } from "bun:test";
import { collectWorkers } from "./workspace-workers";

test("collects nested workers deepest first, and survives a cycle", () => {
	const rows = [
		{ id: "master", parentWorkspaceId: "leaf" },
		{ id: "a", parentWorkspaceId: "master" },
		{ id: "b", parentWorkspaceId: "master" },
		{ id: "leaf", parentWorkspaceId: "a" },
		{ id: "other", parentWorkspaceId: null },
		{ id: "orphan", parentWorkspaceId: "gone" },
	];
	expect(collectWorkers(rows, "master").map((row) => row.id)).toEqual([
		"leaf",
		"b",
		"a",
	]);
	expect(collectWorkers(rows, "other")).toEqual([]);
});
