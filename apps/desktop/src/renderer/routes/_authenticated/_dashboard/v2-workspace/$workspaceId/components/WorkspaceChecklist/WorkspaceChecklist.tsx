import { Trans, useLingui } from "@lingui/react/macro";
import { workspaceTrpc } from "@superset/workspace-client";
import { useState } from "react";
import { ChecklistItems } from "./components/ChecklistItems";

/** The checklist the workspace's agent keeps with `superset ws checklist set`. */
export function WorkspaceChecklist({ workspaceId }: { workspaceId: string }) {
	const { t } = useLingui();
	const { data: checklist } = useWorkspaceChecklist(workspaceId);
	const [showDone, setShowDone] = useState(false);
	const utils = workspaceTrpc.useUtils();
	const save = workspaceTrpc.workspace.setChecklist.useMutation({
		onSuccess: (saved) =>
			utils.workspace.checklist.setData({ id: workspaceId }, saved),
		onError: () => utils.workspace.checklist.invalidate({ id: workspaceId }),
	});

	if (!checklist?.items.length) {
		return (
			<div className="flex h-full w-full min-w-0 flex-1 flex-col items-center justify-center gap-1 p-4 text-center text-muted-foreground text-xs">
				<Trans>No checklist yet</Trans>
				<span className="max-w-full break-words text-[11px]">
					<Trans>
						The agent in this workspace can keep one with{" "}
						<code className="whitespace-normal break-words">
							superset ws checklist set
						</code>
					</Trans>
				</span>
			</div>
		);
	}

	const { items, updatedAt } = checklist;
	// A group header is not a task: only items without sub-items count.
	const entries = items.flatMap((item) =>
		item.children.length > 0 ? item.children : [item],
	);
	const doneCount = entries.filter((entry) => entry.done).length;
	const total = entries.length;

	function setDone(index: number, childIndex: number | null, done: boolean) {
		const next = items.map((item, i) => {
			if (i !== index) return item;
			if (childIndex === null) return { ...item, done };
			return {
				...item,
				children: item.children.map((child, j) =>
					j === childIndex ? { ...child, done } : child,
				),
			};
		});
		utils.workspace.checklist.setData(
			{ id: workspaceId },
			{ items: next, updatedAt },
		);
		save.mutate({ id: workspaceId, items: next, baseUpdatedAt: updatedAt });
	}

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-y-auto p-2 text-xs">
			<div className="flex items-center justify-between gap-2 px-1.5 pb-1 text-muted-foreground">
				<span>
					<Trans>
						{doneCount} of {total} done
					</Trans>
				</span>
				{doneCount > 0 && (
					<button
						type="button"
						onClick={() => setShowDone((current) => !current)}
						className="shrink-0 hover:text-foreground"
					>
						{showDone
							? t({ message: "Hide done" })
							: t({ message: "Show done" })}
					</button>
				)}
			</div>
			<ChecklistItems
				items={items}
				showDone={showDone}
				disabled={save.isPending}
				onDoneChange={setDone}
			/>
		</div>
	);
}

export function useWorkspaceChecklist(workspaceId: string) {
	return workspaceTrpc.workspace.checklist.useQuery(
		{ id: workspaceId },
		{ refetchInterval: 3_000, refetchOnWindowFocus: true },
	);
}
