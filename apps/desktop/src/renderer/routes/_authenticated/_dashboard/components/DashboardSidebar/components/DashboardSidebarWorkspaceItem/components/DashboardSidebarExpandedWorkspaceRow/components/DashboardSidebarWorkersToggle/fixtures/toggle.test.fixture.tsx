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
	return (
		<DashboardSidebarWorkersToggle
			masterId="master"
			workers={{ ids: ["worker-1", "worker-2", "worker-3"], isCollapsed }}
		/>
	);
}

test("collapsing shows the worker count and their most urgent status", () => {
	const { getByRole } = render(<Toggle />);
	const button = getByRole("button");
	expect(button.getAttribute("aria-expanded")).toBe("true");
	expect(button.textContent).toBe("");

	fireEvent.click(button);
	expect(useCollapsedMastersStore.getState().collapsedIds).toEqual(["master"]);
	expect(button.getAttribute("aria-expanded")).toBe("false");
	expect(button.textContent).toBe("3");
	// "Needs input" outranks "working"; the master's own status is not counted.
	expect(button.querySelector(".bg-yellow-500")).not.toBeNull();
	expect(button.querySelector(".bg-red-500")).toBeNull();

	fireEvent.click(button);
	expect(useCollapsedMastersStore.getState().collapsedIds).toEqual([]);
	expect(button.getAttribute("aria-expanded")).toBe("true");
});
