import { expect, mock, test } from "bun:test";
import { fireEvent, render } from "@testing-library/react";
import type { ActivePaneStatus } from "shared/tabs-types";

const statuses = new Map<string, { status: ActivePaneStatus | null }>([
	["master", { status: "failed" }],
	["worker-1", { status: "working" }],
	["worker-2", { status: "permission" }],
	["worker-3", { status: null }],
]);
mock.module(
	"renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarWorkspaceStatusProvider",
	() => ({ useSidebarWorkspaceStatuses: () => statuses }),
);

const { useCollapsedMastersStore } = await import(
	"renderer/stores/collapsed-masters"
);
const { DashboardSidebarWorkersToggle } = await import(
	"../DashboardSidebarWorkersToggle"
);

function Toggle() {
	const isCollapsed = useCollapsedMastersStore((state) =>
		state.collapsedIds.includes("master"),
	);
	const workers = { ids: ["worker-1", "worker-2", "worker-3"], isCollapsed };
	return (
		<>
			<DashboardSidebarWorkersToggle
				masterId="master"
				workers={workers}
				part="chevron"
			/>
			<DashboardSidebarWorkersToggle
				masterId="master"
				workers={workers}
				part="summary"
			/>
		</>
	);
}

test("collapsing shows the worker count and their most urgent status", () => {
	const { getAllByRole } = render(<Toggle />);
	const [chevron] = getAllByRole("button");
	expect(getAllByRole("button")).toHaveLength(1);
	expect(chevron.getAttribute("aria-expanded")).toBe("true");

	fireEvent.click(chevron);
	expect(useCollapsedMastersStore.getState().collapsedIds).toEqual(["master"]);
	const [collapsedChevron, summary] = getAllByRole("button");
	expect(collapsedChevron.getAttribute("aria-expanded")).toBe("false");
	expect(summary.textContent).toBe("3");
	// "Needs input" outranks "working"; the master's own status is not counted.
	expect(summary.querySelector(".bg-yellow-500")).not.toBeNull();
	expect(summary.querySelector(".bg-red-500")).toBeNull();

	fireEvent.click(summary);
	expect(useCollapsedMastersStore.getState().collapsedIds).toEqual([]);
	expect(getAllByRole("button")).toHaveLength(1);
});
