import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const REQUEST_TIMEOUT_MS = 15_000;

export interface PlaneConfig {
	baseUrl: string;
	workspaceSlug: string;
	apiKey: string;
}

export class PlaneApiError extends Error {
	constructor(
		readonly status: number,
		path: string,
	) {
		super(
			status === 404
				? "Not found in the tracker"
				: status === 429
					? "The tracker's request limit is used up; try again in a minute"
					: `The tracker answered ${status} for ${path}`,
		);
		this.name = "PlaneApiError";
	}
}

function configFromEnv(
	env: Record<string, string | undefined>,
): PlaneConfig | null {
	const baseUrl = env.PLANE_BASE_URL?.replace(/\/+$/, "");
	const workspaceSlug = env.PLANE_WORKSPACE_SLUG;
	const apiKey = env.PLANE_API_KEY;
	if (!baseUrl || !workspaceSlug || !apiKey) return null;
	if (!/^https?:\/\//.test(baseUrl)) return null;
	return { baseUrl, workspaceSlug, apiKey };
}

/** `PLANE_*` from the environment, else from the `plane` MCP server the user set up in Claude Code. */
export async function loadPlaneConfig(
	env: Record<string, string | undefined> = process.env,
	claudeConfigPath = join(homedir(), ".claude.json"),
): Promise<PlaneConfig | null> {
	const fromEnv = configFromEnv(env);
	if (fromEnv) return fromEnv;
	try {
		const config = JSON.parse(await readFile(claudeConfigPath, "utf8"));
		return configFromEnv(config?.mcpServers?.plane?.env ?? {});
	} catch {
		return null;
	}
}

function planeUrl(config: PlaneConfig, path: string): URL {
	return new URL(
		`${config.baseUrl}/api/v1/workspaces/${encodeURIComponent(config.workspaceSlug)}/${path}/`,
	);
}

/** GET under `/api/v1/workspaces/<slug>/`. */
export async function planeGet<T>(
	config: PlaneConfig,
	path: string,
	params: Record<string, string> = {},
): Promise<T> {
	const url = planeUrl(config, path);
	for (const [key, value] of Object.entries(params)) {
		url.searchParams.set(key, value);
	}
	const response = await fetch(url, {
		headers: { "X-Api-Key": config.apiKey },
		redirect: "error",
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (!response.ok) throw new PlaneApiError(response.status, path);
	return (await response.json()) as T;
}

/** The only write this client makes: intake triage decisions. */
export async function planePatch(
	config: PlaneConfig,
	path: string,
	body: Record<string, unknown>,
): Promise<void> {
	const response = await fetch(planeUrl(config, path), {
		method: "PATCH",
		headers: { "X-Api-Key": config.apiKey, "Content-Type": "application/json" },
		body: JSON.stringify(body),
		redirect: "error",
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (!response.ok) throw new PlaneApiError(response.status, path);
}

const MAX_PAGES = 5;

/** Every row of a list endpoint, up to `MAX_PAGES` pages of 100. */
export async function planeList<T>(
	config: PlaneConfig,
	path: string,
): Promise<T[]> {
	const rows: T[] = [];
	let cursor: string | undefined;
	for (let page = 0; page < MAX_PAGES; page++) {
		const body = await planeGet<
			T[] | { results: T[]; next_cursor?: string; next_page_results?: boolean }
		>(config, path, { per_page: "100", ...(cursor ? { cursor } : {}) });
		if (Array.isArray(body)) return body;
		rows.push(...body.results);
		if (!body.next_page_results || !body.next_cursor) break;
		cursor = body.next_cursor;
	}
	return rows;
}
