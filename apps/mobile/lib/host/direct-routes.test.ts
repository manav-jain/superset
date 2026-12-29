import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("@react-native-async-storage/async-storage", () => ({
	default: {
		getItem: async () => null,
		setItem: async () => {},
		removeItem: async () => {},
	},
}));

const {
	addDirectAddress,
	directBaseUrl,
	parseTailnetAddress,
	refreshDirectRoutes,
	removeDirectAddress,
	useDirectRoutesStore,
} = await import("./direct-routes");

const MAC = "mac.example.ts.net";
const realFetch = globalThis.fetch;
let online = true;

beforeEach(() => {
	online = true;
	useDirectRoutesStore.setState({ addresses: [], reachable: {} });
	globalThis.fetch = (async (url: string) => {
		if (!online || url !== `http://${MAC}:47630/health`) {
			throw new Error("unreachable");
		}
		return Response.json({ machineId: "machine-1" });
	}) as unknown as typeof fetch;
});
afterAll(() => {
	globalThis.fetch = realFetch;
});

describe("parseTailnetAddress", () => {
	it("takes the name out of what people paste", () => {
		for (const input of [MAC, ` HTTP://${MAC}:47630/health `, `${MAC}.`]) {
			expect(parseTailnetAddress(input)).toBe(MAC);
		}
	});

	it("refuses anything that could resolve without Tailscale", () => {
		for (const input of [
			"100.100.1.1",
			"mac",
			"example.com",
			`${MAC}.evil.com`,
			`evil.com/${MAC}`,
			`user@${MAC}`,
			"",
		]) {
			expect(parseTailnetAddress(input)).toBeNull();
		}
	});
});

describe("direct routes", () => {
	it("goes direct only while the computer answers", async () => {
		addDirectAddress(MAC);
		addDirectAddress("asleep.example.ts.net");
		expect(await refreshDirectRoutes()).toEqual(new Set(["machine-1"]));
		expect(directBaseUrl("machine-1")).toBe(`http://${MAC}:47630`);
		expect(directBaseUrl("machine-2")).toBeNull();

		online = false;
		await refreshDirectRoutes();
		expect(directBaseUrl("machine-1")).toBeNull();
	});

	it("stops using a removed address at once", async () => {
		addDirectAddress(MAC);
		await refreshDirectRoutes();
		removeDirectAddress(MAC);
		expect(directBaseUrl("machine-1")).toBeNull();
	});
});
