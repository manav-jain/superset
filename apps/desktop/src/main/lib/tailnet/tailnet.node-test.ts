import assert from "node:assert/strict";
import http, { type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { TailnetGateway } from "./tailnet-gateway";
import { TailnetRouter } from "./tailnet-router";
import { parseTailscaleStatus } from "./tailscale-status";

const ORG = "org-1";
const HOST_PATH = `/hosts/${ORG}:machine-1`;
const cleanups: (() => void)[] = [];
afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Records what reaches it, and echoes socket messages. */
async function startUpstream(name: string) {
	const seen: { url: string; headers: IncomingHttpHeaders }[] = [];
	const server = http.createServer((req, res) => {
		seen.push({ url: req.url ?? "", headers: req.headers });
		req.resume();
		req.on("end", () => res.end(name));
	});
	const sockets = new WebSocketServer({ server });
	sockets.on("connection", (socket, req) => {
		seen.push({ url: req.url ?? "", headers: req.headers });
		socket.on("message", (data) => socket.send(`${name}:${data}`));
	});
	await new Promise<void>((resolve) =>
		server.listen(0, "127.0.0.1", () => resolve()),
	);
	cleanups.push(() => {
		for (const socket of sockets.clients) socket.terminate();
		server.close();
	});
	return { port: (server.address() as AddressInfo).port, seen };
}

async function startGateway(options: { memberOfHost?: boolean } = {}) {
	const host = await startUpstream("host");
	const gateway = new TailnetGateway({
		machineId: "machine-1",
		getConnection: (org) =>
			org === ORG ? { port: host.port, secret: "local-secret" } : null,
		verifyToken: async (token) =>
			token === "good" ? { sub: "user-1", organizationIds: [ORG] } : null,
		checkAccess: async () => options.memberOfHost ?? true,
	});
	const port = await gateway.listen("127.0.0.1", 0);
	cleanups.push(() => gateway.close());
	return { host, port, url: `http://127.0.0.1:${port}` };
}

function echo(url: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const socket = new WebSocket(url);
		socket.on("open", () => socket.send("hi"));
		socket.on("message", (data) => {
			resolve(String(data));
			socket.close();
		});
		socket.on("error", reject);
	});
}

function requestStatus(port: number, path: string): Promise<number> {
	return new Promise((resolve, reject) => {
		http
			.get(
				{
					host: "127.0.0.1",
					port,
					path,
					headers: { authorization: "Bearer good" },
				},
				(res) => {
					res.resume();
					resolve(res.statusCode ?? 0);
				},
			)
			.on("error", reject);
	});
}

describe("parseTailscaleStatus", () => {
	const status = (over: object = {}) =>
		JSON.stringify({
			BackendState: "Running",
			Self: {
				DNSName: "mac.example.ts.net.",
				TailscaleIPs: ["100.1.1.1", "fd7a::1"],
				UserID: 7,
			},
			Peer: {
				mine: { TailscaleIPs: ["100.1.1.2"], UserID: 7, Online: true },
				asleep: { TailscaleIPs: ["100.1.1.3"], UserID: 7, Online: false },
				theirs: { TailscaleIPs: ["100.1.1.4"], UserID: 8, Online: true },
				tagged: {
					TailscaleIPs: ["100.1.1.5"],
					UserID: 7,
					Online: true,
					Tags: ["tag:ci"],
				},
			},
			...over,
		});

	it("keeps only online devices of the same person", () => {
		assert.deepEqual(parseTailscaleStatus(status()), {
			selfIp: "100.1.1.1",
			selfName: "mac.example.ts.net",
			ownPeerIps: ["100.1.1.2"],
		});
	});

	it("is null while Tailscale is stopped", () => {
		assert.equal(
			parseTailscaleStatus(status({ BackendState: "Stopped" })),
			null,
		);
	});
});

describe("TailnetGateway", () => {
	it("forwards a verified call as the relay would", async () => {
		const { host, url } = await startGateway();
		const response = await fetch(`${url}${HOST_PATH}/trpc/x?token=good`, {
			method: "POST",
			body: "{}",
			headers: {
				"x-superset-user-id": "someone-else",
				origin: "http://localhost:1",
			},
		});
		assert.equal(await response.text(), "host");
		assert.equal(response.headers.get("access-control-allow-origin"), "*");
		assert.equal(host.seen[0]?.url, "/trpc/x");
		const headers = host.seen[0]?.headers;
		assert.equal(headers?.authorization, "Bearer local-secret");
		assert.equal(headers?.["x-superset-user-id"], "user-1");
		assert.equal(headers?.["x-superset-relayed"], "1");
	});

	it("carries sockets", async () => {
		const { url } = await startGateway();
		const ws = url.replace("http", "ws");
		assert.equal(await echo(`${ws}${HOST_PATH}/events?token=good`), "host:hi");
	});

	it("refuses callers without a valid token or a seat on the host", async () => {
		const member = await startGateway();
		const outsider = await startGateway({ memberOfHost: false });
		const status = async (url: string, token: string) =>
			(await fetch(`${url}${HOST_PATH}/trpc/x?token=${token}`)).status;
		assert.equal(await status(member.url, "bad"), 401);
		assert.equal(await status(outsider.url, "good"), 403);
		await assert.rejects(
			echo(`${member.url.replace("http", "ws")}${HOST_PATH}/events?token=bad`),
			/401/,
		);
		assert.deepEqual([...member.host.seen, ...outsider.host.seen], []);
	});

	it("never lets the path choose another machine", async () => {
		const { host, port } = await startGateway();
		const other = await startUpstream("other");
		const target = `127.0.0.1:${other.port}`;
		for (const path of [
			`${HOST_PATH}/\\${target}/trpc/x`,
			`${HOST_PATH}//${target}/trpc/x`,
			`${HOST_PATH}/trpc/../terminal/x`,
			`/hosts/${ORG}:machine-2/trpc/x`,
		]) {
			assert.equal(await requestStatus(port, path), 404, path);
		}
		assert.deepEqual([...host.seen, ...other.seen], []);
	});
});

describe("TailnetRouter", () => {
	it("goes direct to a host on the tailnet and by relay to the rest", async () => {
		const gateway = await startGateway();
		const relay = await startUpstream("relay");
		const router = new TailnetRouter(gateway.port);
		cleanups.push(() => router.close());
		router.setRelayUrl(`http://127.0.0.1:${relay.port}`);

		const self = { selfIp: "127.0.0.1", selfName: null };
		await router.refresh({ ...self, ownPeerIps: [] });
		assert.deepEqual(router.current(), { url: null, machineIds: [] });

		await router.refresh({ ...self, ownPeerIps: ["127.0.0.1"] });
		const { url, machineIds } = router.current();
		assert.deepEqual(machineIds, ["machine-1"]);
		const ws = `${url}`.replace("http", "ws");
		const direct = `${ws}${HOST_PATH}/events?token=good`;
		assert.equal(await echo(direct), "host:hi");
		assert.equal(await echo(`${ws}/hosts/${ORG}:machine-2/events`), "relay:hi");

		const open = new WebSocket(direct);
		await new Promise((resolve) => open.on("open", resolve));
		const closed = new Promise((resolve) => open.on("close", resolve));
		await router.refresh(null);
		await closed;
		assert.deepEqual(router.current(), { url, machineIds: [] });
		assert.equal(await echo(direct), "relay:hi");
	});
});
