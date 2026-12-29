import hostServicePackageJson from "@superset/host-service/package.json" with {
	type: "json",
};
import { getHostId, getHostName } from "@superset/shared/host-info";
import { TAILNET_GATEWAY_PORT } from "@superset/shared/tailnet";
import { verifyJWT } from "@superset/shared/verify-jwt";
import { loadToken } from "lib/trpc/routers/auth/utils/auth-functions";
import { env } from "main/env.main";
import { appState } from "main/lib/app-state";
import { createCloudApiClient } from "main/lib/cloud-api-client";
import { getHostServiceCoordinator } from "main/lib/host-service-coordinator";
import { TailnetGateway } from "./tailnet-gateway";
import { TailnetRouter } from "./tailnet-router";
import { readTailscaleStatus, type TailscaleStatus } from "./tailscale-status";

export type { TailnetRoutes } from "./tailnet-router";

const REFRESH_INTERVAL_MS = 30_000;

export interface TailnetAccess {
	enabled: boolean;
	state: "off" | "listening" | "tailscale-unavailable" | "failed";
	address: string | null;
}

export const tailnetRouter = new TailnetRouter(TAILNET_GATEWAY_PORT);

const gateway = new TailnetGateway({
	machineId: getHostId(),
	getConnection: (organizationId) =>
		getHostServiceCoordinator().getConnection(organizationId),
	verifyToken: (token) => verifyJWT(token, env.NEXT_PUBLIC_API_URL),
	checkAccess: async (token, routingKey) => {
		const { allowed } = await createCloudApiClient(
			token,
		).host.checkAccess.query({ hostId: routingKey });
		return allowed;
	},
});

let boundIp: string | null = null;
let address: string | null = null;
let state: TailnetAccess["state"] = "off";
let refreshing: Promise<void> = Promise.resolve();
let timer: NodeJS.Timeout | null = null;
const registeredOrganizationIds = new Set<string>();

function closeGateway(next: TailnetAccess["state"]): void {
	gateway.close();
	boundIp = null;
	address = null;
	state = next;
	registeredOrganizationIds.clear();
}

async function reconcileGateway(status: TailscaleStatus | null): Promise<void> {
	if (!appState.data.tailnetAccessEnabled) {
		closeGateway("off");
		return;
	}
	if (!status) {
		closeGateway("tailscale-unavailable");
		return;
	}
	if (boundIp !== status.selfIp) {
		try {
			await gateway.listen(status.selfIp, TAILNET_GATEWAY_PORT);
			boundIp = status.selfIp;
			state = "listening";
		} catch (error) {
			console.error("[tailnet] gateway failed to listen:", error);
			closeGateway("failed");
			return;
		}
	}
	address = status.selfName ?? status.selfIp;
	await registerHosts();
}

// Registration is what puts this machine in the other device's host list. The
// host-service does it only when it connects to the relay, which may be off.
async function registerHosts(): Promise<void> {
	const { token } = await loadToken();
	if (!token) return;
	for (const organizationId of getHostServiceCoordinator().getActiveOrganizationIds()) {
		if (registeredOrganizationIds.has(organizationId)) continue;
		try {
			await createCloudApiClient(token, organizationId).host.ensure.mutate({
				organizationId,
				machineId: getHostId(),
				name: getHostName(),
				version: hostServicePackageJson.version,
				platform: `${process.platform}-${process.arch}`,
				installSource: "desktop",
			});
			registeredOrganizationIds.add(organizationId);
		} catch (error) {
			console.warn("[tailnet] host registration failed:", error);
		}
	}
}

function refresh(): Promise<void> {
	refreshing = refreshing
		.then(async () => {
			const status = await readTailscaleStatus();
			await reconcileGateway(status);
			await tailnetRouter.refresh(status);
		})
		.catch((error) => console.error("[tailnet] refresh failed:", error));
	return refreshing;
}

export function startTailnet(): void {
	if (timer) return;
	void refresh();
	timer = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
}

export function stopTailnet(): void {
	if (timer) clearInterval(timer);
	timer = null;
	closeGateway("off");
	tailnetRouter.close();
}

export function getTailnetAccess(): TailnetAccess {
	return {
		enabled: appState.data.tailnetAccessEnabled ?? false,
		state,
		address,
	};
}

export async function setTailnetAccess(
	enabled: boolean,
): Promise<TailnetAccess> {
	appState.data.tailnetAccessEnabled = enabled;
	await appState.write();
	await refresh();
	return getTailnetAccess();
}
