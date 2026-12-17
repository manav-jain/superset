import type { WorkspaceChecklistItem } from "@superset/shared/workspace-checklist";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { LuChevronRight } from "react-icons/lu";
import { ChecklistRow } from "../ChecklistRow";

interface ChecklistItemsProps {
	items: WorkspaceChecklistItem[];
	showDone: boolean;
	disabled: boolean;
	onDoneChange: (
		index: number,
		childIndex: number | null,
		done: boolean,
	) => void;
}

/**
 * An item with sub-items is a group header, not a task: it shows its done/total
 * count and starts collapsed once every sub-item is done.
 */
export function ChecklistItems({
	items,
	showDone,
	disabled,
	onDoneChange,
}: ChecklistItemsProps) {
	// Keyed by text: the agent rewrites the whole list, so indexes shift.
	const [collapsedByUser, setCollapsedByUser] = useState<
		ReadonlyMap<string, boolean>
	>(new Map());
	const hasGroups = items.some((item) => item.children.length > 0);

	return (
		<ul>
			{items.map((item, index) => {
				const key = `${index}:${item.text}`;
				if (item.children.length === 0) {
					if (item.done && !showDone) return null;
					return (
						<li key={key}>
							<ChecklistRow
								text={item.text}
								done={item.done}
								disabled={disabled}
								onDoneChange={(done) => onDoneChange(index, null, done)}
								leading={hasGroups && <span className="size-4 shrink-0" />}
							/>
						</li>
					);
				}
				const doneCount = item.children.filter((child) => child.done).length;
				const allDone = doneCount === item.children.length;
				const isCollapsed = collapsedByUser.get(item.text) ?? allDone;
				return (
					<li key={key}>
						<button
							type="button"
							aria-expanded={!isCollapsed}
							onClick={() =>
								setCollapsedByUser((current) =>
									new Map(current).set(item.text, !isCollapsed),
								)
							}
							className="flex w-full items-center gap-2 rounded-sm px-1.5 py-1 text-left font-medium hover:bg-muted/50"
						>
							<span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
								<LuChevronRight
									className={cn(
										"size-3 transition-transform",
										!isCollapsed && "rotate-90",
									)}
								/>
							</span>
							<span
								title={item.text}
								className={cn(
									"min-w-0 flex-1 truncate leading-4",
									allDone && "text-muted-foreground",
								)}
							>
								{item.text}
							</span>
							<span className="shrink-0 font-normal text-muted-foreground tabular-nums leading-4">
								{doneCount}/{item.children.length}
							</span>
						</button>
						{!isCollapsed && (
							<ul className="ml-6">
								{item.children.map((child, childIndex) =>
									child.done && !showDone && !allDone ? null : (
										<li key={`${childIndex}:${child.text}`}>
											<ChecklistRow
												text={child.text}
												done={child.done}
												disabled={disabled}
												onDoneChange={(done) =>
													onDoneChange(index, childIndex, done)
												}
											/>
										</li>
									),
								)}
							</ul>
						)}
					</li>
				);
			})}
		</ul>
	);
}
