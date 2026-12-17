import { afterEach, expect, test } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { DashboardSidebarWorkspaceLeadIndicator } from "./DashboardSidebarWorkspaceLeadIndicator";

afterEach(cleanup);

function renderLead(
	props: Partial<Parameters<typeof DashboardSidebarWorkspaceLeadIndicator>[0]>,
) {
	return render(
		<DashboardSidebarWorkspaceLeadIndicator
			workspaceStatus={null}
			isCreatePending={false}
			{...props}
		/>,
	).container;
}

test("live agent state shows its own glyph, an idle row a quiet dot", () => {
	const working = renderLead({ workspaceStatus: "working" });
	expect(working.querySelector("[data-lead]")?.getAttribute("data-lead")).toBe(
		"working",
	);
	cleanup();

	const needsInput = renderLead({ workspaceStatus: "permission" });
	expect(needsInput.querySelector(".bg-yellow-500")).not.toBeNull();
	cleanup();

	const idle = renderLead({});
	expect(idle.querySelector("svg")).toBeNull();
	expect(idle.querySelector("span.rounded-full")?.className).toContain(
		"bg-muted-foreground/50",
	);
});

test("a dead or unborn sandbox outranks the agent", () => {
	const failed = renderLead({
		sandboxStatus: "failed",
		workspaceStatus: "working",
	});
	expect(failed.querySelector(".bg-red-500")).not.toBeNull();
	expect(failed.querySelector("[data-lead]")?.getAttribute("data-lead")).toBe(
		"failed",
	);
	cleanup();

	const provisioning = renderLead({
		sandboxStatus: "provisioning",
	});
	expect(
		provisioning.querySelector("[data-lead]")?.getAttribute("data-lead"),
	).toBe("creating");
	expect(provisioning.querySelector(".text-emerald-500")).toBeNull();
});
