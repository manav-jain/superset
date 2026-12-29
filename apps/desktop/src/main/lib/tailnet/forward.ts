import http, {
	type IncomingMessage,
	type OutgoingHttpHeaders,
	type ServerResponse,
} from "node:http";
import https from "node:https";
import type { Duplex } from "node:stream";

export interface ForwardTarget {
	/** Full URL to request, path and query included. */
	url: URL;
	headers: OutgoingHttpHeaders;
	/** Source address to connect from; the connect fails if this machine lost it. */
	localAddress?: string;
}

export const CORS_HEADERS = {
	"access-control-allow-origin": "*",
	"access-control-expose-headers": "*",
};

const CONNECT_TIMEOUT_MS = 10_000;

function openUpstream(req: IncomingMessage, target: ForwardTarget) {
	const { request } = target.url.protocol === "https:" ? https : http;
	const upstream = request(target.url, {
		method: req.method,
		headers: { ...target.headers, host: target.url.host },
		localAddress: target.localAddress,
	});
	upstream.on("socket", (socket) => {
		if (!socket.connecting) return;
		const timer = setTimeout(
			() => upstream.destroy(new Error("Connect timed out")),
			CONNECT_TIMEOUT_MS,
		);
		const clear = () => clearTimeout(timer);
		socket.once("connect", clear);
		socket.once("close", clear);
	});
	return upstream;
}

export function forwardRequest(
	req: IncomingMessage,
	res: ServerResponse,
	target: ForwardTarget,
	responseHeaders: OutgoingHttpHeaders = {},
): void {
	const upstream = openUpstream(req, target);
	upstream.on("response", (response) => {
		res.writeHead(response.statusCode ?? 502, {
			...response.headers,
			...responseHeaders,
		});
		response.on("error", () => res.destroy());
		response.pipe(res);
	});
	upstream.on("error", () => {
		if (res.headersSent) {
			res.destroy();
			return;
		}
		res.writeHead(502, CORS_HEADERS);
		res.end();
	});
	res.on("close", () => {
		if (!res.writableFinished) upstream.destroy();
	});
	req.pipe(upstream);
}

function headText(response: IncomingMessage): string {
	const lines = [
		`HTTP/1.1 ${response.statusCode} ${response.statusMessage ?? ""}`,
	];
	for (let i = 0; i < response.rawHeaders.length; i += 2) {
		lines.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}`);
	}
	return `${lines.join("\r\n")}\r\n\r\n`;
}

export function refuseUpgrade(socket: Duplex, status: number): void {
	socket.end(
		`HTTP/1.1 ${status} ${http.STATUS_CODES[status] ?? ""}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
	);
}

export function forwardUpgrade(
	req: IncomingMessage,
	socket: Duplex,
	head: Buffer,
	target: ForwardTarget,
): void {
	const upstream = openUpstream(req, target);
	socket.on("error", () => socket.destroy());
	socket.on("close", () => upstream.destroy());
	upstream.on("upgrade", (response, upstreamSocket, upstreamHead) => {
		upstreamSocket.on("error", () => upstreamSocket.destroy());
		upstreamSocket.on("close", () => socket.destroy());
		socket.on("close", () => upstreamSocket.destroy());
		if (socket.destroyed) {
			upstreamSocket.destroy();
			return;
		}
		socket.write(headText(response));
		if (upstreamHead.length > 0) socket.write(upstreamHead);
		if (head.length > 0) upstreamSocket.write(head);
		upstreamSocket.pipe(socket).pipe(upstreamSocket);
	});
	upstream.on("response", (response) => {
		response.resume();
		refuseUpgrade(socket, response.statusCode ?? 502);
	});
	upstream.on("error", () => {
		if (!socket.destroyed) refuseUpgrade(socket, 502);
	});
	upstream.end();
}
