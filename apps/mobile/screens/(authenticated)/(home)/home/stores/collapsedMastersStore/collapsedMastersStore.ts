import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface CollapsedMastersStore {
	/** Workspaces whose workers are hidden in the list. */
	collapsedIds: string[];
	toggle: (workspaceId: string) => void;
}

// Bounds the saved list, which also keeps ids of deleted masters.
const MAX_COLLAPSED_MASTERS = 200;

export const useCollapsedMastersStore = create<CollapsedMastersStore>()(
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
		{
			name: "collapsed-masters-v1",
			storage: createJSONStorage(() => AsyncStorage),
		},
	),
);
