import { useRelayEndpoint } from "renderer/hooks/useRelayEndpoint";
import { useTailnetRoutesStore } from "renderer/stores/tailnet-routes";

/**
 * Base URL for reaching remote hosts (terminal, eventBus, tRPC): the relay, or
 * the main process's tailnet router, which serves the same paths and picks the
 * direct route or the relay for each host.
 */
export function useRelayUrl(): string {
	const relayUrl = useRelayEndpoint();
	const tailnetUrl = useTailnetRoutesStore((state) => state.url);
	return tailnetUrl ?? relayUrl;
}
