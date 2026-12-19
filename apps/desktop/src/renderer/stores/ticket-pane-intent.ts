import { create } from "zustand";

/** A sidebar request to open a ticket pane once its workspace's layout is ready. */
export interface TicketPaneIntent {
	workspaceId: string;
	identifier: string;
	url: string;
}

interface TicketPaneIntentState {
	intent: TicketPaneIntent | null;
	request: (intent: TicketPaneIntent) => void;
	consume: (workspaceId: string) => TicketPaneIntent | null;
}

export const useTicketPaneIntent = create<TicketPaneIntentState>(
	(set, get) => ({
		intent: null,
		request: (intent) => set({ intent }),
		consume: (workspaceId) => {
			const { intent } = get();
			if (!intent || intent.workspaceId !== workspaceId) return null;
			set({ intent: null });
			return intent;
		},
	}),
);
