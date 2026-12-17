import type { AppRouter } from "@superset/host-service";
import type { inferRouterOutputs } from "@trpc/server";

export type WorkspaceTicket =
	inferRouterOutputs<AppRouter>["tickets"]["listByWorkspaces"]["workspaces"][number]["tickets"][number];
