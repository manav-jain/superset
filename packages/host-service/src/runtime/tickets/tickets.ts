import { setTimeout as sleep } from "node:timers/promises";
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { HostDb } from "../../db";
import {
	pullRequests,
	type TicketLinkSource,
	terminalAgentBindings,
	tickets,
	workspacePullRequests,
	workspaces,
	workspaceTickets,
} from "../../db/schema";
import { TranscriptTail } from "../transcript-tail";
import {
	loadPlaneConfig,
	PlaneApiError,
	type PlaneConfig,
	planeGet,
	planeList,
	planePatch,
} from "./plane-client";
import {
	findTicketRefsInText,
	findTicketRefsInTranscript,
	type TicketRef,
} from "./ticket-refs";
import {
	INTAKE_STATUSES,
	type IntakeStatus,
	type TicketDetail,
	type TicketPerson,
	type TicketPriority,
	type TicketStateGroup,
	type TicketSummary,
} from "./types";

const MINUTE_MS = 60_000;
const OPEN_TICKET_TTL_MS = 2 * MINUTE_MS;
const CLOSED_TICKET_TTL_MS = 30 * MINUTE_MS;
const MISSING_RETRY_MS = 10 * MINUTE_MS;
const FAILURE_RETRY_MS = MINUTE_MS;
const DIRECTORY_TTL_MS = 60 * MINUTE_MS;
const QUICK_SYNC_MS = 50;
const SUMMARY_EXPAND = { expand: "state,assignees,labels,project,parent" };

interface PlaneUser {
	id: string;
	display_name?: string;
	first_name?: string;
	last_name?: string;
	avatar?: string | null;
}

interface PlaneProject {
	id: string;
	identifier: string;
}

interface PlaneWorkItem {
	id: string;
	sequence_id: number;
	name: string;
	description_html: string | null;
	priority: TicketPriority;
	state: { name: string; group: TicketStateGroup; color: string | null };
	project: PlaneProject;
	assignees: PlaneUser[];
	labels: { name: string; color: string | null }[];
	parent: string | { id: string } | null;
	created_by: string | null;
	created_at: string;
	updated_at: string;
	start_date: string | null;
	target_date: string | null;
	completed_at: string | null;
	intake?: TicketSummary["intake"];
}

/** An intake queue entry. Its item carries ids where a work item carries objects. */
interface PlaneIntakeRecord {
	issue: string;
	status: number;
	snoozed_till: string | null;
	issue_detail: Omit<PlaneWorkItem, "project" | "assignees" | "labels"> & {
		assignees: string[];
	};
}

export type TriageDecision =
	| { status: "accepted" | "declined" | "pending" }
	| { status: "snoozed"; snoozedTill: string }
	| { status: "duplicate"; duplicateOf: string };

const INTAKE_STATUS_CODES = Object.fromEntries(
	Object.entries(INTAKE_STATUSES).map(([code, status]) => [status, code]),
) as Record<IntakeStatus, string>;

function toPerson(user: PlaneUser): TicketPerson {
	const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
	return {
		name: fullName || user.display_name || "",
		avatarUrl: user.avatar?.startsWith("https://") ? user.avatar : null,
	};
}

function refKey(ref: TicketRef): string {
	if ("identifier" in ref) return ref.identifier;
	return "sequenceId" in ref
		? `${ref.projectId}#${ref.sequenceId}`
		: ref.workItemId;
}

function isClosed(summary: TicketSummary): boolean {
	return (
		summary.state.group === "completed" || summary.state.group === "cancelled"
	);
}

/** Links tracker (Plane) tickets to workspaces and keeps their last-known state. Read-only towards the tracker. */
export class TicketRuntimeManager {
	private readonly transcripts = new TranscriptTail();
	private readonly backfilledWorkspaces = new Set<string>();
	/** Refs and tickets whose last fetch failed, with when to try again. */
	private readonly retryAt = new Map<string, number>();
	private directory: {
		expiresAt: number;
		projects: Map<string, string>;
		members: Map<string, TicketPerson>;
	} | null = null;
	private background: Promise<void> | null = null;

	constructor(
		private readonly db: HostDb,
		private readonly loadConfig: () => Promise<PlaneConfig | null> = () =>
			loadPlaneConfig(),
	) {}

	/**
	 * The tickets linked to each workspace, newest link first, from the local
	 * copy. New links and stale tickets are picked up behind the answer.
	 */
	async listByWorkspaces(workspaceIds: string[]) {
		const config = await this.loadConfig();
		if (config) {
			this.background ??= this.syncWorkspaces(config, workspaceIds)
				.catch((error) => {
					console.warn("[host-service:tickets] Sync failed", { error });
				})
				.finally(() => {
					this.background = null;
				});
		}
		// Most syncs only read the database; wait for those so `syncing` means a real fetch.
		await Promise.race([this.background, sleep(QUICK_SYNC_MS)]);
		const rows = this.linkedRows(workspaceIds);
		return {
			configured: config !== null,
			syncing: this.background !== null,
			workspaces: workspaceIds.map((workspaceId) => ({
				workspaceId,
				tickets: rows
					.filter((row) => row.workspaceId === workspaceId)
					.map((row) => ({ ...row.summary, source: row.source })),
			})),
		};
	}

	/** Link a ticket by id (`BACKEND-12`) or tracker URL. Restores one the user unlinked. */
	async linkTicket(workspaceId: string, reference: string): Promise<void> {
		const config = await this.requireConfig();
		const { projects } = await this.getDirectory(config);
		const [ref] = findTicketRefsInText(reference, new Set(projects.values()), {
			anyCase: true,
		});
		if (!ref) throw new Error("Use a ticket id like BACKEND-123 or its URL");
		this.retryAt.delete(refKey(ref));
		const identifier = await this.resolve(config, ref);
		if (!identifier) throw new Error("Ticket not found in the tracker");
		this.saveLink(workspaceId, identifier, "manual");
	}

	unlinkTicket(workspaceId: string, identifier: string): void {
		this.db
			.update(workspaceTickets)
			.set({ hiddenAt: Date.now() })
			.where(
				and(
					eq(workspaceTickets.workspaceId, workspaceId),
					eq(workspaceTickets.identifier, identifier),
				),
			)
			.run();
	}

	async refreshTickets(identifiers: string[]): Promise<void> {
		const config = await this.requireConfig();
		for (const identifier of identifiers) {
			await this.fetchTicket(config, `work-items/${identifier}`);
		}
	}

	async linkTicketsInTranscript(
		workspaceId: string,
		transcriptPath: string,
	): Promise<void> {
		const config = await this.loadConfig();
		if (!config) return;
		await this.scanTranscript(config, workspaceId, transcriptPath).catch(
			(error) => {
				console.warn("[host-service:tickets] Transcript scan failed", {
					transcriptPath,
					error,
				});
			},
		);
	}

	async getTicket(identifier: string): Promise<TicketDetail> {
		const config = await this.requireConfig();
		const item = await this.fetchTicket(config, `work-items/${identifier}`);
		const { members } = await this.getDirectory(config);
		const path = `projects/${item.project.id}/work-items/${item.id}`;
		const optional = <T>(load: Promise<T>): Promise<T | null> =>
			load.catch((error) => {
				console.warn("[host-service:tickets] Ticket detail is incomplete", {
					identifier,
					error,
				});
				return null;
			});
		const parentId =
			typeof item.parent === "string" ? item.parent : item.parent?.id;
		const [parent, links, attachments, comments, activity] = await Promise.all([
			parentId
				? optional(
						this.fetchTicket(
							config,
							`projects/${item.project.id}/work-items/${parentId}`,
						),
					)
				: null,
			optional(
				planeList<{ id: string; title: string | null; url: string }>(
					config,
					`${path}/links`,
				),
			),
			optional(
				planeList<{ id: string; attributes?: { name?: string } }>(
					config,
					`${path}/attachments`,
				),
			),
			optional(
				planeList<{
					id: string;
					actor: string | null;
					comment_html: string;
					created_at: string;
				}>(config, `${path}/comments`),
			),
			optional(
				planeList<{
					id: string;
					actor: string | null;
					field: string | null;
					old_value: string | null;
					new_value: string | null;
					created_at: string;
				}>(config, `${path}/activities`),
			),
		]);
		const person = (id: string | null) => (id && members.get(id)) || null;
		const parentSummary = parent && this.toSummary(config, parent);
		return {
			...this.toSummary(config, item),
			descriptionHtml: item.description_html ?? "",
			labels: item.labels.map(({ name, color }) => ({ name, color })),
			createdBy: person(item.created_by),
			createdAt: item.created_at,
			startDate: item.start_date,
			targetDate: item.target_date,
			completedAt: item.completed_at,
			parent: parentSummary && {
				identifier: parentSummary.identifier,
				title: parentSummary.title,
				url: parentSummary.url,
			},
			links:
				links?.map(({ id, title, url }) => ({
					id,
					title: title || url,
					url,
				})) ?? null,
			attachments:
				attachments?.map(({ id, attributes }) => ({
					id,
					name: attributes?.name ?? id,
				})) ?? null,
			comments:
				comments
					?.map((comment) => ({
						id: comment.id,
						author: person(comment.actor),
						html: comment.comment_html,
						createdAt: comment.created_at,
					}))
					.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) ?? null,
			activity:
				activity
					?.map((entry) => ({
						id: entry.id,
						actor: person(entry.actor),
						field: entry.field,
						oldValue: entry.old_value,
						newValue: entry.new_value,
						createdAt: entry.created_at,
					}))
					.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) ?? null,
		};
	}

	/** Accept, decline, snooze or mark a ticket in the intake queue as a duplicate. */
	async triageTicket(
		identifier: string,
		decision: TriageDecision,
	): Promise<void> {
		const config = await this.requireConfig();
		const item = await this.fetchTicket(config, `work-items/${identifier}`);
		if (!item.intake) throw new Error("This ticket is not in intake");
		const body: Record<string, unknown> = {
			status: Number(INTAKE_STATUS_CODES[decision.status]),
		};
		if (decision.status === "snoozed") body.snoozed_till = decision.snoozedTill;
		if (decision.status === "duplicate") {
			const target = await this.fetchTicket(
				config,
				`work-items/${decision.duplicateOf}`,
			);
			body.duplicate_to = target.id;
		}
		await planePatch(
			config,
			`projects/${item.project.id}/intake-issues/${item.id}`,
			body,
		);
		await this.fetchTicket(config, `work-items/${identifier}`);
	}

	private async requireConfig(): Promise<PlaneConfig> {
		const config = await this.loadConfig();
		if (!config) throw new Error("The tracker is not set up on this machine");
		return config;
	}

	private async syncWorkspaces(
		config: PlaneConfig,
		workspaceIds: string[],
	): Promise<void> {
		for (const workspaceId of workspaceIds) {
			await this.linkFromNames(config, workspaceId);
			if (this.backfilledWorkspaces.has(workspaceId)) continue;
			this.backfilledWorkspaces.add(workspaceId);
			const sessions = this.db
				.selectDistinct({ path: terminalAgentBindings.transcriptPath })
				.from(terminalAgentBindings)
				.where(
					and(
						eq(terminalAgentBindings.workspaceId, workspaceId),
						isNotNull(terminalAgentBindings.transcriptPath),
					),
				)
				.all();
			for (const { path } of sessions) {
				// A deleted transcript is normal; the rest of the workspace still counts.
				if (path)
					await this.scanTranscript(config, workspaceId, path).catch(() => {});
			}
		}
		const now = Date.now();
		const stale = new Set(
			this.linkedRows(workspaceIds)
				.filter(({ summary, fetchedAt }) => {
					const ttl = isClosed(summary)
						? CLOSED_TICKET_TTL_MS
						: OPEN_TICKET_TTL_MS;
					return now - fetchedAt > ttl;
				})
				.map((row) => row.summary.identifier),
		);
		for (const identifier of stale) {
			await this.attempt(identifier, () =>
				this.fetchTicket(config, `work-items/${identifier}`),
			);
		}
	}

	/** Ids in the workspace's name and branch, and in the titles and branches of its PRs. */
	private async linkFromNames(
		config: PlaneConfig,
		workspaceId: string,
	): Promise<void> {
		const workspace = this.db
			.select({ name: workspaces.name, branch: workspaces.branch })
			.from(workspaces)
			.where(eq(workspaces.id, workspaceId))
			.get();
		if (!workspace) return;
		const prs = this.db
			.select({ title: pullRequests.title, branch: pullRequests.headBranch })
			.from(workspacePullRequests)
			.innerJoin(
				pullRequests,
				eq(workspacePullRequests.pullRequestId, pullRequests.id),
			)
			.where(
				and(
					eq(workspacePullRequests.workspaceId, workspaceId),
					isNull(workspacePullRequests.hiddenAt),
				),
			)
			.all();
		const { projects } = await this.getDirectory(config);
		const text = [workspace.name, workspace.branch]
			.concat(prs.flatMap((pr) => [pr.title, pr.branch]))
			.join("\n");
		await this.linkRefs(
			config,
			workspaceId,
			findTicketRefsInText(text, new Set(projects.values()), { anyCase: true }),
			"branch",
		);
	}

	private async scanTranscript(
		config: PlaneConfig,
		workspaceId: string,
		transcriptPath: string,
	): Promise<void> {
		// Before the scan: it moves past the lines it reads, so it must not run without the project keys.
		const { projects } = await this.getDirectory(config);
		await this.transcripts.scan(transcriptPath, (lines, pendingToolUseIds) =>
			this.linkRefs(
				config,
				workspaceId,
				findTicketRefsInTranscript(
					lines,
					new Set(projects.values()),
					pendingToolUseIds,
				),
				"session",
			),
		);
	}

	private async linkRefs(
		config: PlaneConfig,
		workspaceId: string,
		refs: TicketRef[],
		source: TicketLinkSource,
	): Promise<void> {
		const unique = new Map(refs.map((ref) => [refKey(ref), ref]));
		for (const [key, ref] of unique) {
			const identifier = await this.attempt(key, () =>
				this.resolve(config, ref),
			);
			if (identifier) this.saveLink(workspaceId, identifier, source);
		}
	}

	/** Runs a fetch unless its last failure is recent; a failure is remembered, not thrown. */
	private async attempt<T>(
		key: string,
		run: () => Promise<T>,
	): Promise<T | null> {
		if ((this.retryAt.get(key) ?? 0) > Date.now()) return null;
		try {
			const result = await run();
			this.retryAt.delete(key);
			return result;
		} catch (error) {
			const missing = error instanceof PlaneApiError && error.status === 404;
			this.retryAt.set(
				key,
				Date.now() + (missing ? MISSING_RETRY_MS : FAILURE_RETRY_MS),
			);
			if (!missing)
				console.warn("[host-service:tickets] Ticket fetch failed", {
					key,
					error,
				});
			return null;
		}
	}

	private async resolve(
		config: PlaneConfig,
		ref: TicketRef,
	): Promise<string | null> {
		if ("workItemId" in ref) {
			const known = this.db
				.select({ identifier: tickets.identifier })
				.from(tickets)
				.where(eq(tickets.workItemId, ref.workItemId))
				.get();
			if (known) return known.identifier;
			const item = await this.fetchTicket(
				config,
				`projects/${ref.projectId}/work-items/${ref.workItemId}`,
			);
			return this.toSummary(config, item).identifier;
		}
		let identifier: string;
		if ("identifier" in ref) identifier = ref.identifier;
		else {
			const { projects } = await this.getDirectory(config);
			const key = projects.get(ref.projectId);
			if (!key) return null;
			identifier = `${key}-${ref.sequenceId}`;
		}
		const known = this.db
			.select({ identifier: tickets.identifier })
			.from(tickets)
			.where(eq(tickets.identifier, identifier))
			.get();
		if (!known) await this.fetchTicket(config, `work-items/${identifier}`);
		return identifier;
	}

	private saveLink(
		workspaceId: string,
		identifier: string,
		source: TicketLinkSource,
	): void {
		const insert = this.db
			.insert(workspaceTickets)
			.values({ workspaceId, identifier, source, linkedAt: Date.now() });
		if (source === "manual") {
			insert
				.onConflictDoUpdate({
					target: [workspaceTickets.workspaceId, workspaceTickets.identifier],
					set: { hiddenAt: null },
				})
				.run();
		} else insert.onConflictDoNothing().run();
	}

	private async fetchTicket(
		config: PlaneConfig,
		path: string,
	): Promise<PlaneWorkItem> {
		const item = await planeGet<PlaneWorkItem>(
			config,
			path,
			SUMMARY_EXPAND,
		).catch((error) => {
			if (error instanceof PlaneApiError && error.status === 404)
				return this.fetchIntakeItem(config, path, error);
			throw error;
		});
		const summary = this.toSummary(config, item);
		const row = {
			workItemId: item.id,
			summaryJson: JSON.stringify(summary),
			fetchedAt: Date.now(),
		};
		this.db
			.insert(tickets)
			.values({ identifier: summary.identifier, ...row })
			.onConflictDoUpdate({ target: tickets.identifier, set: row })
			.run();
		return item;
	}

	/** The work-item API answers 404 for an item still in intake; the intake API has it. */
	private async fetchIntakeItem(
		config: PlaneConfig,
		path: string,
		notFound: PlaneApiError,
	): Promise<PlaneWorkItem> {
		const { projects, members } = await this.getDirectory(config);
		let [, projectId, workItemId] =
			path.match(/^projects\/([^/]+)\/work-items\/([^/]+)$/) ?? [];
		const [, key, number] = path.match(/^work-items\/([A-Z0-9]+)-(\d+)$/) ?? [];
		if (key) {
			projectId = [...projects].find(
				([, identifier]) => identifier === key,
			)?.[0];
			if (!projectId) throw notFound;
			workItemId = this.db
				.select({ workItemId: tickets.workItemId })
				.from(tickets)
				.where(eq(tickets.identifier, `${key}-${Number(number)}`))
				.get()?.workItemId;
			// ponytail: scans the whole queue (up to 500) once per ticket; the id is kept after that.
			workItemId ??= (
				await planeList<PlaneIntakeRecord>(
					config,
					`projects/${projectId}/intake-issues`,
				)
			).find(
				(record) => record.issue_detail.sequence_id === Number(number),
			)?.issue;
		}
		if (!projectId || !workItemId) throw notFound;
		const record = await planeGet<PlaneIntakeRecord>(
			config,
			`projects/${projectId}/intake-issues/${workItemId}`,
		);
		const detail = record.issue_detail;
		return {
			...detail,
			project: { id: projectId, identifier: projects.get(projectId) ?? "" },
			assignees: detail.assignees.map((id) => {
				const person = members.get(id);
				return { id, display_name: person?.name, avatar: person?.avatarUrl };
			}),
			// ponytail: intake gives label ids only; no names until the item is accepted.
			labels: [],
			intake: {
				status:
					INTAKE_STATUSES[
						String(record.status) as keyof typeof INTAKE_STATUSES
					] ?? "pending",
				snoozedTill: record.snoozed_till,
			},
		};
	}

	private toSummary(config: PlaneConfig, item: PlaneWorkItem): TicketSummary {
		const identifier = `${item.project.identifier}-${item.sequence_id}`;
		return {
			identifier,
			title: item.name,
			url: `${config.baseUrl}/${config.workspaceSlug}/browse/${identifier}/`,
			priority: item.priority,
			state: {
				name: item.state.name,
				group: item.state.group,
				color: item.state.color,
			},
			assignees: item.assignees.map(toPerson),
			updatedAt: item.updated_at,
			...(item.intake && { intake: item.intake }),
		};
	}

	private async getDirectory(config: PlaneConfig) {
		if (this.directory && this.directory.expiresAt > Date.now())
			return this.directory;
		const [projects, members] = await Promise.all([
			planeList<PlaneProject>(config, "projects"),
			planeList<PlaneUser>(config, "members"),
		]);
		this.directory = {
			expiresAt: Date.now() + DIRECTORY_TTL_MS,
			projects: new Map(
				projects.map((project) => [project.id, project.identifier]),
			),
			members: new Map(members.map((user) => [user.id, toPerson(user)])),
		};
		return this.directory;
	}

	private linkedRows(workspaceIds: string[]) {
		return this.db
			.select({
				workspaceId: workspaceTickets.workspaceId,
				source: workspaceTickets.source,
				summaryJson: tickets.summaryJson,
				fetchedAt: tickets.fetchedAt,
			})
			.from(workspaceTickets)
			.innerJoin(tickets, eq(workspaceTickets.identifier, tickets.identifier))
			.where(
				and(
					inArray(workspaceTickets.workspaceId, workspaceIds),
					isNull(workspaceTickets.hiddenAt),
				),
			)
			.orderBy(desc(workspaceTickets.linkedAt))
			.all()
			.map(({ summaryJson, ...row }) => ({
				...row,
				summary: JSON.parse(summaryJson) as TicketSummary,
			}));
	}
}
