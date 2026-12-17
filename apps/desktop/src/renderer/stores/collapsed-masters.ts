import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

interface CollapsedMastersState {
	/** Workspaces whose nested workers are hidden in the sidebar. */
	collapsedIds: string[];
	toggle: (workspaceId: string) => void;
}

// Bounds the persisted list, which also keeps ids of masters deleted while
// collapsed. Past it the oldest master just expands again.
const MAX_COLLAPSED_MASTERS = 200;

export const useCollapsedMastersStore = create<CollapsedMastersState>()(
	devtools(
		persist(
			(set) => ({
				collapsedIds: [],
				toggle: (workspaceId) =>
					set(({ collapsedIds }) => ({
						collapsedIds: collapsedIds.includes(workspaceId)
							? collapsedIds.filter((id) => id !== workspaceId)
							: [...collapsedIds, workspaceId].slice(-MAX_COLLAPSED_MASTERS),
					})),
			}),
			{ name: "sidebar-collapsed-masters" },
		),
		{ name: "CollapsedMastersStore" },
	),
);
