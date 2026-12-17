import type { AppRouter } from "@superset/host-service";
import type { inferRouterOutputs } from "@trpc/server";

export type TicketDetail = inferRouterOutputs<AppRouter>["tickets"]["get"];
