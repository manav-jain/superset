import AsyncStorage from "@react-native-async-storage/async-storage";
import { TAILNET_GATEWAY_PORT } from "@superset/shared/tailnet";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const PROBE_TIMEOUT_MS = 3_000;

interface DirectRoutesState {
	/** MagicDNS names of the computers to reach without the relay. */
	addresses: string[];
	/** Machine id by address, for each computer that answered the last probe. */
	reachable: Record<string, string>;
}

export const useDirectRoutesStore = create<DirectRoutesState>()(
	persist((): DirectRoutesState => ({ addresses: [], reachable: {} }), {
		name: "direct-routes-v1",
		storage: createJSONStorage(() => AsyncStorage),
		partialize: ({ addresses }) => ({ addresses }) as DirectRoutesState,
	}),
);

/**
 * The bare MagicDNS name in what the user typed or pasted, or null. Only
 * `ts.net` names: they stop resolving when Tailscale is off, so the session
 * token cannot follow a bare 100.x address onto another network.
 */
export function parseTailnetAddress(input: string): string | null {
	const name = input
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, "")
		.replace(/[:/].*$/, "")
		.replace(/\.$/, "");
	return /^[a-z0-9-]+(\.[a-z0-9-]+)+\.ts\.net$/.test(name) ? name : null;
}

function baseUrl(address: string): string {
	return `http://${address}:${TAILNET_GATEWAY_PORT}`;
}

async function probe(address: string): Promise<string | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
	try {
		const response = await fetch(`${baseUrl(address)}/health`, {
			signal: controller.signal,
		});
		const body = (await response.json()) as { machineId?: unknown };
		return typeof body.machineId === "string" ? body.machineId : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

function hydrated(): Promise<void> {
	const { persist } = useDirectRoutesStore;
	if (persist.hasHydrated()) return Promise.resolve();
	return new Promise((resolve) => {
		const stop = persist.onFinishHydration(() => {
			stop();
			resolve();
		});
	});
}

/** Finds which computers answer now, and returns their machine ids. */
export async function refreshDirectRoutes(): Promise<Set<string>> {
	await hydrated();
	const { addresses } = useDirectRoutesStore.getState();
	const found = await Promise.all(
		addresses.map(async (address) => [address, await probe(address)] as const),
	);
	const current = new Set(useDirectRoutesStore.getState().addresses);
	const reachable = Object.fromEntries(
		found.filter(
			(entry): entry is readonly [string, string] =>
				entry[1] !== null && current.has(entry[0]),
		),
	);
	useDirectRoutesStore.setState({ reachable });
	return new Set(Object.values(reachable));
}

/** Base URL that stands in for the relay's, or null to use the relay. */
export function directBaseUrl(machineId: string): string | null {
	const { reachable } = useDirectRoutesStore.getState();
	const address = Object.keys(reachable).find(
		(name) => reachable[name] === machineId,
	);
	return address ? baseUrl(address) : null;
}

export function addDirectAddress(address: string): void {
	useDirectRoutesStore.setState(({ addresses }) => ({
		addresses: [...new Set([...addresses, address])],
	}));
}

export function removeDirectAddress(address: string): void {
	useDirectRoutesStore.setState(({ addresses, reachable }) => {
		const { [address]: _removed, ...rest } = reachable;
		return {
			addresses: addresses.filter((item) => item !== address),
			reachable: rest,
		};
	});
}
