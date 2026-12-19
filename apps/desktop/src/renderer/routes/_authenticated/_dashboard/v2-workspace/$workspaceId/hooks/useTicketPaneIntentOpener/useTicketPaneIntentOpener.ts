import { useEffect } from "react";
import { useTicketPaneIntent } from "renderer/stores/ticket-pane-intent";
import type { PaneTarget } from "../../types";

export function useTicketPaneIntentOpener({
	workspaceId,
	isLayoutReady,
	viewer,
}: {
	workspaceId: string;
	isLayoutReady: boolean;
	viewer: PaneTarget;
}): void {
	const pendingIntent = useTicketPaneIntent((s) => s.intent);

	useEffect(() => {
		if (!isLayoutReady) return;
		if (pendingIntent?.workspaceId !== workspaceId) return;
		const intent = useTicketPaneIntent.getState().consume(workspaceId);
		if (!intent) return;
		viewer.reveal();
		viewer.store.getState().addTab({
			panes: [
				{
					kind: "ticket",
					data: { identifier: intent.identifier, url: intent.url },
				},
			],
		});
	}, [pendingIntent, workspaceId, isLayoutReady, viewer]);
}
