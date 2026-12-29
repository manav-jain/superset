import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);

// A GUI app does not inherit the shell PATH, so look where Tailscale installs.
const CLI_PATHS =
	process.platform === "win32"
		? ["C:\\Program Files\\Tailscale\\tailscale.exe"]
		: [
				"/usr/local/bin/tailscale",
				"/opt/homebrew/bin/tailscale",
				"/Applications/Tailscale.app/Contents/MacOS/Tailscale",
				"/usr/bin/tailscale",
			];

export interface TailscaleStatus {
	selfIp: string;
	/** This device's MagicDNS name, which the mobile app connects to. */
	selfName: string | null;
	/** Online devices signed in to Tailscale as the same person as this one. */
	ownPeerIps: string[];
}

interface StatusNode {
	DNSName?: string;
	TailscaleIPs?: string[] | null;
	UserID?: number;
	Online?: boolean;
	Tags?: string[] | null;
}

function ipv4Of(node: StatusNode | undefined): string | undefined {
	return node?.TailscaleIPs?.find((ip) => ip.includes("."));
}

/**
 * Null unless Tailscale is connected. Peers of other people, and tagged
 * machines, are left out: a client sends its session token to the peers it
 * finds here, and Tailscale vouches only for who owns each one.
 */
export function parseTailscaleStatus(json: string): TailscaleStatus | null {
	const status = JSON.parse(json) as {
		BackendState?: string;
		Self?: StatusNode;
		Peer?: Record<string, StatusNode> | null;
	};
	const selfIp = ipv4Of(status.Self);
	const userId = status.Self?.UserID;
	if (status.BackendState !== "Running" || !selfIp) return null;
	const isOwn = (peer: StatusNode) =>
		userId !== undefined &&
		peer.UserID === userId &&
		!status.Self?.Tags?.length &&
		!peer.Tags?.length;
	return {
		selfIp,
		selfName: status.Self?.DNSName?.replace(/\.$/, "") || null,
		ownPeerIps: Object.values(status.Peer ?? {}).flatMap((peer) => {
			const ip = ipv4Of(peer);
			return ip && peer.Online && isOwn(peer) ? [ip] : [];
		}),
	};
}

export async function readTailscaleStatus(): Promise<TailscaleStatus | null> {
	const cli = CLI_PATHS.find((path) => existsSync(path));
	if (!cli) return null;
	try {
		const { stdout } = await run(cli, ["status", "--json"], {
			timeout: 5_000,
			maxBuffer: 16 * 1024 * 1024,
			// The macOS app binary opens its window unless told it is the CLI.
			env: { ...process.env, TAILSCALE_BE_CLI: "1" },
		});
		return parseTailscaleStatus(stdout);
	} catch (error) {
		console.warn(
			"[tailnet] tailscale status failed:",
			error instanceof Error ? error.message : error,
		);
		return null;
	}
}
