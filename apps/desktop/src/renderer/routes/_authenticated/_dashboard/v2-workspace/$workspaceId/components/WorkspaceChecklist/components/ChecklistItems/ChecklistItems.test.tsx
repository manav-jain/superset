import { afterEach, expect, test } from "bun:test";
import { ChecklistItems } from "./ChecklistItems";

const { cleanup, fireEvent, render } = await import("@testing-library/react");
afterEach(cleanup);

const items = [
	{
		text: "Purge",
		done: false,
		children: [
			{ text: "Delete rows", done: true },
			{ text: "Sweep S3", done: false },
		],
	},
	{
		text: "Shipped",
		done: false,
		children: [{ text: "Deploy fix", done: true }],
	},
	{ text: "Old step", done: true, children: [] },
	{ text: "Tell finance", done: false, children: [] },
];

function renderItems(showDone: boolean) {
	return render(
		<ChecklistItems
			items={items}
			showDone={showDone}
			disabled={false}
			onDoneChange={() => {}}
		/>,
	);
}

test("open groups show only open items; finished groups start collapsed", () => {
	const view = renderItems(false);
	expect(view.getByText("Sweep S3")).toBeTruthy();
	expect(view.getByText("Tell finance")).toBeTruthy();
	expect(view.queryByText("Delete rows")).toBeNull();
	expect(view.queryByText("Old step")).toBeNull();
	expect(view.queryByText("Deploy fix")).toBeNull();
	expect(view.getByText("1/1")).toBeTruthy();

	fireEvent.click(view.getByRole("button", { name: /Purge/ }));
	expect(view.queryByText("Sweep S3")).toBeNull();
	expect(view.getByText("1/2")).toBeTruthy();

	fireEvent.click(view.getByRole("button", { name: /Shipped/ }));
	expect(view.getByText("Deploy fix")).toBeTruthy();
});

test("show done brings done items back", () => {
	const view = renderItems(true);
	expect(view.getByText("Delete rows")).toBeTruthy();
	expect(view.getByText("Old step")).toBeTruthy();
});
