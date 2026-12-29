import { create } from "zustand";

interface TailnetRoutesState {
	/** Main-process router that stands in for the relay; null while unused. */
	url: string | null;
	/** Hosts reached directly over Tailscale. */
	machineIds: string[];
}

export const useTailnetRoutesStore = create<TailnetRoutesState>(() => ({
	url: null,
	machineIds: [],
}));
