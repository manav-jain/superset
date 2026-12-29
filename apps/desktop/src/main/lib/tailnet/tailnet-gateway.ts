import http, { type IncomingMessage } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import {
	buildUpstreamHeaders,
	SUPERSET_RELAYED_HEADER,
} from "@superset/shared/host-routing";
import {
	CORS_HEADERS,
	type ForwardTarget,
	forwardRequest,
	forwardUpgrade,
	refuseUpgrade,
} from "./forward";
import { parseHostPath } from "./host-path";

const ALLOWED_TTL_MS = 15 * 60 * 1000;
const DENIED_TTL_MS = 30 * 1000;
// The host-service tRPC routers the relay forwards; every other path is a socket.
const HTTP_PREFIXES = ["/trpc/", "/chat-v3/trpc/"];

export interface TailnetGatewayDeps {
	machineId: string;
	getConnection: (
		organizationId: string,
	) => { port: number; secret: string } | null;
	verifyToken: (
		token: string,
	) => Promise<{ sub: string; organizationIds: string[] } | null>;
	/** Whether the token's user is on this host's member list. */
	checkAccess: (token: string, routingKey: string) => Promise<boolean>;
}

type Decision = { target: ForwardTarget } | { status: number };

/**
 * Serves this machine's host-services to its owner's other devices over
 * Tailscale. It answers the relay's own `/hosts/<key>/...` paths and applies
 * the relay's checks, so a client can swap one for the other.
 */
export class TailnetGateway {
	private server: http.Server | null = null;
	private readonly sockets = new Set<Socket>();
	private readonly access = new Map<
		string,
		{ allowed: boolean; expiresAt: number }
	>();

	constructor(private readonly deps: TailnetGatewayDeps) {}

	async listen(host: string, port: number): Promise<number> {
		this.close();
		const server = http.createServer((req, res) => {
			if (req.method === "OPTIONS") {
				res.writeHead(204, {
					...CORS_HEADERS,
					"access-control-allow-methods": "GET,POST,OPTIONS",
					"access-control-allow-headers":
						req.headers["access-control-request-headers"] ?? "*",
				});
				res.end();
				return;
			}
			if (req.url === "/health") {
				res.writeHead(200, { "content-type": "application/json" });
				res.end(JSON.stringify({ machineId: this.deps.machineId }));
				return;
			}
			void this.decide(req, "http").then((decision) => {
				if ("target" in decision) {
					forwardRequest(req, res, decision.target, CORS_HEADERS);
					return;
				}
				res.writeHead(decision.status, CORS_HEADERS);
				res.end();
			});
		});
		server.on("upgrade", (req, socket, head) => {
			socket.on("error", () => socket.destroy());
			void this.decide(req, "socket").then((decision) => {
				if ("target" in decision) {
					forwardUpgrade(req, socket, head, decision.target);
				} else {
					refuseUpgrade(socket, decision.status);
				}
			});
		});
		server.on("connection", (socket) => {
			this.sockets.add(socket);
			socket.on("close", () => this.sockets.delete(socket));
		});
		await new Promise<void>((resolve, reject) => {
			server.once("error", reject);
			server.listen(port, host, () => {
				server.off("error", reject);
				resolve();
			});
		});
		server.on("error", (error) => console.error("[tailnet] gateway:", error));
		this.server = server;
		return (server.address() as AddressInfo).port;
	}

	close(): void {
		this.server?.close();
		this.server = null;
		for (const socket of this.sockets) socket.destroy();
		this.access.clear();
	}

	private async decide(
		req: IncomingMessage,
		kind: "http" | "socket",
	): Promise<Decision> {
		const path = parseHostPath(req.url ?? "");
		if (!path || path.machineId !== this.deps.machineId) return { status: 404 };
		// Joined as text: resolved against a base, `/\\other.host/` would name
		// another machine, which would then be sent this host's secret.
		const url = new URL(`http://127.0.0.1${path.rest}`);
		if (
			kind === "http" &&
			!HTTP_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
		) {
			return { status: 404 };
		}

		const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
		const token = bearer ?? url.searchParams.get("token");
		if (!token) return { status: 401 };
		const user = await this.deps.verifyToken(token).catch(() => null);
		if (!user) return { status: 401 };
		if (!user.organizationIds.includes(path.organizationId)) {
			return { status: 403 };
		}
		try {
			if (!(await this.isAllowed(user.sub, token, path.routingKey))) {
				return { status: 403 };
			}
		} catch {
			return { status: 500 };
		}

		const connection = this.deps.getConnection(path.organizationId);
		if (!connection) return { status: 503 };
		url.port = String(connection.port);
		url.searchParams.delete("token");
		const incoming = new Headers();
		for (const [name, value] of Object.entries(req.headers)) {
			if (value === undefined || name === "origin") continue;
			incoming.set(name, Array.isArray(value) ? value.join(", ") : value);
		}
		return {
			target: {
				url,
				headers: {
					...buildUpstreamHeaders(incoming, user.sub),
					[SUPERSET_RELAYED_HEADER]: "1",
					authorization: `Bearer ${connection.secret}`,
				},
			},
		};
	}

	private async isAllowed(
		userId: string,
		token: string,
		routingKey: string,
	): Promise<boolean> {
		const key = `${userId} ${routingKey}`;
		const cached = this.access.get(key);
		if (cached && cached.expiresAt > Date.now()) return cached.allowed;
		const allowed = await this.deps.checkAccess(token, routingKey);
		this.access.set(key, {
			allowed,
			expiresAt: Date.now() + (allowed ? ALLOWED_TTL_MS : DENIED_TTL_MS),
		});
		return allowed;
	}
}
