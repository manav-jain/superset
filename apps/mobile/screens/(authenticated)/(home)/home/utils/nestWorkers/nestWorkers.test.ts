import { describe, expect, it } from "bun:test";
import { nestWorkers } from "./nestWorkers";

const row = (id: string, parentWorkspaceId: string | null = null) => ({
	id,
	parentWorkspaceId,
});
const shape = (rows: ReturnType<typeof nestWorkers<ReturnType<typeof row>>>) =>
	rows.map(({ row: { id }, depth }) => `${depth}:${id}`);
const open = () => false;

describe("nestWorkers", () => {
	const tree = [
		row("grandchild", "worker"),
		row("other"),
		row("worker", "master"),
		row("master"),
	];

	it("puts workers under their master and keeps the order of the masters", () => {
		expect(shape(nestWorkers(tree, open))).toEqual([
			"0:other",
			"0:master",
			"1:worker",
			"2:grandchild",
		]);
	});

	it("hides a collapsed master's workers but still names them all", () => {
		const nested = nestWorkers(tree, (id) => id === "master");
		expect(shape(nested)).toEqual(["0:other", "0:master"]);
		expect(nested[1]?.workers).toEqual({
			ids: ["worker", "grandchild"],
			collapsed: true,
		});
	});

	it("shows a worker as a plain row when it is pinned or its master is gone", () => {
		const rows = [row("master"), row("pinned", "master"), row("orphan", "x")];
		expect(shape(nestWorkers(rows, open, (id) => id === "pinned"))).toEqual([
			"0:master",
			"0:pinned",
			"0:orphan",
		]);
	});

	it("never drops workspaces that name each other as master", () => {
		expect(shape(nestWorkers([row("a", "b"), row("b", "a")], open))).toEqual([
			"0:a",
			"0:b",
		]);
	});
});
