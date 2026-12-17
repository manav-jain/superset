import type { GetPaneKey } from "@superset/panes";
import {
	type PagePaneData,
	type PaneViewerData,
	SUBAGENT_PANE_KIND,
	type SubagentPaneData,
	type TicketPaneData,
} from "../../types";

export const PULL_REQUEST_PANE_KEY = "pull-request";

export const getPaneKey: GetPaneKey<PaneViewerData> = ({ kind, data }) => {
	switch (kind) {
		case "page":
			return `page:${(data as PagePaneData).slug}`;
		case SUBAGENT_PANE_KIND: {
			const { terminalId, subagentId } = data as SubagentPaneData;
			return `subagent:${terminalId}:${subagentId}`;
		}
		case "ticket":
			return `ticket:${(data as TicketPaneData).identifier}`;
		case "pull-request":
			return PULL_REQUEST_PANE_KEY;
		default:
			return undefined;
	}
};
