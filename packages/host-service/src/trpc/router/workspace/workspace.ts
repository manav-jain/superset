import { basename } from "node:path";
import {
	type WorkspaceChecklistItem,
	workspaceChecklistSchema,
} from "@superset/shared/workspace-checklist";
import { workspaceTagsInputSchema } from "@superset/shared/workspace-tags";
import { TRPCError } from "@trpc/server";
import { eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import type { HostDb } from "../../../db";
import { projects, workspaceChecklists, workspaces } from "../../../db/schema";
import { isMissingPath } from "../../../runtime/path-state";
import {
	getLocalWorkspace,
	getWorkspaceTags,
	getWorkspaceTagsByWorkspaceId,
	toCloudShape,
	updateLocalWorkspace,
} from "../../../workspaces/local-workspace-store";
import { cancelAndWaitWorkspaceTitleCommit } from "../../../workspaces/workspace-title-jobs";
import { protectedProcedure, router } from "../../index";
import { resolveWorktreePath } from "../git/utils/resolve-worktree";
import { destroyWorkspaceWithWorkers } from "../workspace-cleanup";

function assertValidParent(db: HostDb, id: string, parentId: string) {
	let cursor: string | null = parentId;
	while (cursor) {
		if (cursor === id) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "A workspace cannot be nested under itself or its own child",
			});
		}
		const row = getLocalWorkspace(db, cursor);
		if (!row && cursor !== parentId) return;
		if (!row) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: `Parent workspace ${cursor} not found on this host`,
			});
		}
		cursor = row.parentWorkspaceId;
	}
}

function readChecklist(
	db: HostDb,
	workspaceId: string,
): { items: WorkspaceChecklistItem[]; updatedAt: number | null } {
	const row = db
		.select()
		.from(workspaceChecklists)
		.where(eq(workspaceChecklists.workspaceId, workspaceId))
		.get();
	if (!row) return { items: [], updatedAt: null };
	const parsed = workspaceChecklistSchema.safeParse(JSON.parse(row.itemsJson));
	return {
		items: parsed.success ? parsed.data : [],
		updatedAt: row.updatedAt,
	};
}

export const workspaceRouter = router({
	get: protectedProcedure
		.input(z.object({ id: z.string() }))
		.query(({ ctx, input }) => {
			const localWorkspace = ctx.db.query.workspaces
				.findFirst({ where: eq(workspaces.id, input.id) })
				.sync();

			if (!localWorkspace) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Workspace not found",
				});
			}

			return {
				...localWorkspace,
				worktreeExists: !isMissingPath(localWorkspace.worktreePath),
			};
		}),

	/**
	 * The repositories a workspace holds, primary first. A workspace holds one
	 * repository, at its root, until multi-repo workspaces land; the shape is
	 * the one they will return.
	 */
	repositories: protectedProcedure
		.input(z.object({ workspaceId: z.string() }))
		.query(({ ctx, input }) => {
			const workspace = ctx.db.query.workspaces
				.findFirst({ where: eq(workspaces.id, input.workspaceId) })
				.sync();
			if (!workspace) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Workspace not found",
				});
			}
			const project = workspace.projectId
				? ctx.db.query.projects
						.findFirst({ where: eq(projects.id, workspace.projectId) })
						.sync()
				: undefined;
			return [
				{
					id: workspace.id,
					path: ".",
					name: basename(project?.repoPath ?? workspace.worktreePath),
					primary: true,
				},
			];
		}),

	/**
	 * Authoritative list of this host's workspaces, served entirely from
	 * host.db — works with zero cloud availability. Rows are shaped like
	 * cloud rows (plus local extras) so consumers of either read path agree.
	 * Archived (tombstoned) rows are excluded unless the caller opts in —
	 * only the workspaces board does, for its Merged/Deleted columns.
	 */
	list: protectedProcedure
		.input(z.object({ includeArchived: z.boolean().default(false) }).optional())
		.query(({ ctx, input }) => {
			const deletedProjectIds = new Set(
				ctx.db
					.select({ id: projects.id })
					.from(projects)
					.where(isNotNull(projects.deletedAt))
					.all()
					.map((project) => project.id),
			);
			const rows = input?.includeArchived
				? ctx.db
						.select()
						.from(workspaces)
						.all()
						.filter(
							(row) => !row.projectId || !deletedProjectIds.has(row.projectId),
						)
				: ctx.db
						.select()
						.from(workspaces)
						.where(isNull(workspaces.archivedAt))
						.all();
			const projectNameById = new Map(
				ctx.db
					.select({
						id: projects.id,
						name: projects.name,
						repoPath: projects.repoPath,
					})
					.from(projects)
					.all()
					.map((project) => [
						project.id,
						project.name || basename(project.repoPath),
					]),
			);
			// Tags are the caller's own: on a shared host each user files the
			// same workspaces into their own folders.
			const tagsByWorkspaceId = getWorkspaceTagsByWorkspaceId(
				ctx.db,
				rows.map((row) => row.id),
				ctx.userId,
			);
			return rows.map((row) => ({
				...toCloudShape(row, ctx.organizationId),
				tags: tagsByWorkspaceId.get(row.id) ?? [],
				worktreePath: row.worktreePath,
				// Tombstones' worktrees are gone by definition; stat-checking an
				// unbounded, forever-growing archive on every poll adds up.
				worktreeExists:
					row.archivedAt == null ? !isMissingPath(row.worktreePath) : false,
				projectName: row.projectId
					? (projectNameById.get(row.projectId) ?? null)
					: null,
				// Host-only: the frozen cloud shape never had an activity signal.
				lastActivityAt: row.lastActivityAt,
				parentWorkspaceId: row.parentWorkspaceId,
				archivedAt: row.archivedAt,
				archiveReason: row.archiveReason,
			}));
		}),

	/**
	 * Rename / branch-repoint / task-link update, local-first: the host.db
	 * row commits and broadcasts immediately; the cloud mirror push is
	 * best-effort (the reconciler retries when unreachable). `branch` only
	 * re-points the record — callers rename the git branch themselves.
	 */
	update: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				name: z.string().min(1).optional(),
				branch: z.string().min(1).optional(),
				taskId: z.string().uuid().nullable().optional(),
				tags: workspaceTagsInputSchema.optional(),
				parentWorkspaceId: z.string().uuid().nullable().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const current = ctx.db.query.workspaces
				.findFirst({ where: eq(workspaces.id, input.id) })
				.sync();
			if (!current) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Workspace not found",
				});
			}
			const patch: {
				name?: string;
				branch?: string;
				taskId?: string | null;
				tags?: string[];
				parentWorkspaceId?: string | null;
			} = {};
			if (input.name !== undefined) patch.name = input.name;
			if (input.branch !== undefined) patch.branch = input.branch;
			if (input.taskId !== undefined) patch.taskId = input.taskId;
			if (input.tags !== undefined) patch.tags = input.tags;
			if (input.parentWorkspaceId) {
				assertValidParent(ctx.db, input.id, input.parentWorkspaceId);
			}
			if (input.parentWorkspaceId !== undefined)
				patch.parentWorkspaceId = input.parentWorkspaceId;
			if (Object.keys(patch).length === 0) {
				return {
					...toCloudShape(current, ctx.organizationId),
					tags: getWorkspaceTags(ctx.db, current.id, ctx.userId),
				};
			}
			if (patch.name !== undefined || patch.branch !== undefined)
				await cancelAndWaitWorkspaceTitleCommit(ctx.db, input.id);
			const updated = updateLocalWorkspace(
				{ db: ctx.db, eventBus: ctx.eventBus, userId: ctx.userId },
				input.id,
				patch,
			);
			if (!updated) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Workspace not found",
				});
			}
			if (patch.name !== undefined && patch.name !== current.name)
				ctx.terminalAgentStore.queueSessionTitle(input.id, patch.name);
			// Linking a task to a workspace starts work on it — move it to
			// In Progress. Best-effort cloud call; the update never blocks.
			if (typeof input.taskId === "string") {
				const taskId = input.taskId;
				void ctx.api.task.start.mutate({ id: taskId }).catch((err) => {
					console.warn(
						`[workspace.update] failed to mark task ${taskId} as started:`,
						err,
					);
				});
			}
			return {
				...toCloudShape(updated, ctx.organizationId),
				tags: getWorkspaceTags(ctx.db, updated.id, ctx.userId),
			};
		}),

	checklist: protectedProcedure
		.input(z.object({ id: z.string() }))
		.query(({ ctx, input }) => readChecklist(ctx.db, input.id)),

	/**
	 * Replaces the workspace's checklist. `baseUpdatedAt` makes the write
	 * fail if the list changed since the caller read it.
	 */
	setChecklist: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				items: workspaceChecklistSchema,
				baseUpdatedAt: z.number().nullable().optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			if (!getLocalWorkspace(ctx.db, input.id)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Workspace not found",
				});
			}
			if (
				input.baseUpdatedAt !== undefined &&
				input.baseUpdatedAt !== readChecklist(ctx.db, input.id).updatedAt
			) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "The checklist changed since it was read",
				});
			}
			const row = {
				itemsJson: JSON.stringify(input.items),
				updatedAt: Date.now(),
			};
			ctx.db
				.insert(workspaceChecklists)
				.values({ workspaceId: input.id, ...row })
				.onConflictDoUpdate({
					target: workspaceChecklists.workspaceId,
					set: row,
				})
				.run();
			return { items: input.items, updatedAt: row.updatedAt };
		}),

	// Workspaces are host-owned now; the cloud list it proxied is gone. Kept as
	// an empty read so released clients that still call it don't error.
	gitStatus: protectedProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const worktreePath = resolveWorktreePath(ctx, input.id);
			const git = await ctx.git(worktreePath);
			const status = await git.status();

			return {
				workspaceId: input.id,
				branch: status.current,
				files: status.files.map((f) => ({
					path: f.path,
					index: f.index,
					workingDir: f.working_dir,
				})),
				isClean: status.isClean(),
			};
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			// Legacy external surface used by CLI/SDK/MCP. Preserve its
			// non-interactive contract while reusing the v2 cleanup path:
			// force covers the git semantics (no dirty-worktree prompt), but
			// teardown still runs — a failure lands in `warnings` since there
			// is nobody to prompt for a force-retry (#6174).
			// Force stops at the workspace that was named: nobody has seen its
			// workers' unsaved work, so that blocks the delete instead.
			return destroyWorkspaceWithWorkers(
				ctx,
				{
					workspaceId: input.id,
					deleteBranch: false,
					force: true,
					teardownMode: "best-effort",
				},
				{ forceWorkers: false },
			);
		}),
});
