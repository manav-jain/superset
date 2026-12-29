import { parseHostRoutingKey } from "@superset/shared/host-routing";

export interface HostPath {
	routingKey: string;
	organizationId: string;
	machineId: string;
	/** What follows `/hosts/<routing key>`, query included. */
	rest: string;
}

/** Splits the relay's `/hosts/<organization>:<machine>/...` request path. */
export function parseHostPath(requestUrl: string): HostPath | null {
	const match = /^\/hosts\/([^/?]+)(\/(?!\/).*)$/.exec(requestUrl);
	if (!match) return null;
	let routingKey: string;
	try {
		routingKey = decodeURIComponent(match[1] ?? "");
	} catch {
		return null;
	}
	const parsed = parseHostRoutingKey(routingKey);
	return parsed ? { routingKey, ...parsed, rest: match[2] ?? "/" } : null;
}
