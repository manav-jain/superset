import { EventEmitter } from "node:events";
import http, { type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import {
	CORS_HEADERS,
	type ForwardTarget,
	forwardRequest,
	forwardUpgrade,
	refuseUpgrade,
} from "./forward";
import { parseHostPath } from "./host-path";
import type { TailscaleStatus } from "./tailscale-status";

const PROBE_TIMEOUT_MS = 3_000;
const PROBE_ATTEMPTS = 2;

export interface TailnetRoutes {
	/** Use in place of the relay's URL. Null until a host is found on the tailnet. */
	url: string | null;
	machineIds: string[];
}

interface Route {
	ip: string;
	selfIp: string;
}

async function probe(ip: string, port: number): Promise<string | null> {
	for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt++) {
		try {
			const response = await fetch(`http://${ip}:${port}/health`, {
				signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
			});
			const body = (await response.json()) as { machineId?: unknown };
			return typeof body.machineId === "string" ? body.machineId : null;
		} catch {}
	}
	return null;
}

/**
 * A loopback stand-in for the relay. A host found on the tailnet is reached
 * directly, and every other request goes on to the relay, so the renderer
 * keeps one base URL and its content policy needs no tailnet addresses.
 */
export class TailnetRouter extends EventEmitter<{ change: [TailnetRoutes] }> {
	private relayUrl: string | null = null;
	private routes = new Map<string, Route>();
	private url: string | null = null;
	private server: http.Server | null = null;
	private readonly sockets = new Map<string, Set<Duplex>>();

	constructor(private readonly gatewayPort: number) {
		super();
	}

	current(): TailnetRoutes {
		return { url: this.url, machineIds: [...this.routes.keys()] };
	}

	setRelayUrl(relayUrl: string): void {
		this.relayUrl = relayUrl;
	}

	async refresh(status: TailscaleStatus | null): Promise<void> {
		const next = new Map<string, Route>();
		if (status) {
			await Promise.all(
				status.ownPeerIps.map(async (ip) => {
					const machineId = await probe(ip, this.gatewayPort);
					if (machineId) next.set(machineId, { ip, selfIp: status.selfIp });
				}),
			);
		}
		const changed = [
			...new Set([...this.routes.keys(), ...next.keys()]),
		].filter((machineId) => {
			const before = this.routes.get(machineId);
			const after = next.get(machineId);
			return before?.ip !== after?.ip || before?.selfIp !== after?.selfIp;
		});
		if (changed.length === 0) return;
		// Stays up once started: a base URL that came and went would rebuild
		// every client, while a dropped route only reconnects over the relay.
		if (!this.server) await this.start();
		this.routes = next;
		for (const machineId of changed) {
			for (const socket of this.sockets.get(machineId) ?? []) socket.destroy();
		}
		this.emit("change", this.current());
	}

	close(): void {
		this.server?.close();
		this.server?.closeAllConnections();
		this.server = null;
		this.url = null;
		this.routes.clear();
		for (const sockets of this.sockets.values()) {
			for (const socket of sockets) socket.destroy();
		}
	}

	private async start(): Promise<void> {
		const server = http.createServer((req, res) => {
			const target = this.targetOf(req);
			if (target) {
				forwardRequest(req, res, target);
				return;
			}
			res.writeHead(502, CORS_HEADERS);
			res.end();
		});
		server.on("upgrade", (req, socket, head) => {
			const target = this.targetOf(req);
			if (!target) {
				refuseUpgrade(socket, 502);
				return;
			}
			const machineId = parseHostPath(req.url ?? "")?.machineId;
			if (machineId) this.track(machineId, socket);
			forwardUpgrade(req, socket, head, target);
		});
		await new Promise<void>((resolve, reject) => {
			server.once("error", reject);
			server.listen(0, "127.0.0.1", () => {
				server.off("error", reject);
				resolve();
			});
		});
		server.on("error", (error) => console.error("[tailnet] router:", error));
		this.server = server;
		this.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	}

	private targetOf(req: IncomingMessage): ForwardTarget | null {
		const requestUrl = req.url ?? "/";
		const machineId = parseHostPath(requestUrl)?.machineId;
		const route = machineId ? this.routes.get(machineId) : undefined;
		const base = route
			? `http://${route.ip}:${this.gatewayPort}`
			: this.relayUrl;
		if (!base || !requestUrl.startsWith("/")) return null;
		return {
			url: new URL(`${base}${requestUrl}`),
			headers: req.headers,
			// Without Tailscale these addresses can belong to another network.
			// Connecting from the tailnet address fails there instead.
			localAddress: route?.selfIp,
		};
	}

	private track(machineId: string, socket: Duplex): void {
		const sockets = this.sockets.get(machineId) ?? new Set<Duplex>();
		this.sockets.set(machineId, sockets);
		sockets.add(socket);
		socket.on("close", () => sockets.delete(socket));
	}
}
