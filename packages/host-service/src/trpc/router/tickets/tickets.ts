import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../../index";

const identifierSchema = z.string().regex(/^[A-Z][A-Z0-9]*-\d+$/);

async function asBadRequest<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (error) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: error instanceof Error ? error.message : String(error),
		});
	}
}

/** Tracker (Plane) tickets linked to workspaces. Nothing here changes the tracker. */
export const ticketsRouter = router({
	listByWorkspaces: protectedProcedure
		.input(z.object({ workspaceIds: z.array(z.string()) }))
		.query(({ ctx, input }) =>
			ctx.runtime.tickets.listByWorkspaces(input.workspaceIds),
		),
	get: protectedProcedure
		.input(z.object({ identifier: identifierSchema }))
		.query(({ ctx, input }) =>
			asBadRequest(() => ctx.runtime.tickets.getTicket(input.identifier)),
		),
	link: protectedProcedure
		.input(z.object({ workspaceId: z.string(), reference: z.string().min(1) }))
		.mutation(({ ctx, input }) =>
			asBadRequest(() =>
				ctx.runtime.tickets.linkTicket(input.workspaceId, input.reference),
			),
		),
	unlink: protectedProcedure
		.input(z.object({ workspaceId: z.string(), identifier: identifierSchema }))
		.mutation(({ ctx, input }) => {
			ctx.runtime.tickets.unlinkTicket(input.workspaceId, input.identifier);
		}),
	refresh: protectedProcedure
		.input(z.object({ identifiers: z.array(identifierSchema) }))
		.mutation(({ ctx, input }) =>
			asBadRequest(() => ctx.runtime.tickets.refreshTickets(input.identifiers)),
		),
});
