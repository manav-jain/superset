import { observable } from "@trpc/server/observable";
import {
	getTailnetAccess,
	setTailnetAccess,
	type TailnetRoutes,
	tailnetRouter,
} from "main/lib/tailnet";
import { z } from "zod";
import { publicProcedure, router } from "../..";

export const createTailnetRouter = () => {
	return router({
		getAccess: publicProcedure.query(() => getTailnetAccess()),

		setAccess: publicProcedure
			.input(z.object({ enabled: z.boolean() }))
			.mutation(({ input }) => setTailnetAccess(input.enabled)),

		routes: publicProcedure
			.input(z.object({ relayUrl: z.string().url() }))
			.subscription(({ input }) => {
				return observable<TailnetRoutes>((emit) => {
					tailnetRouter.setRelayUrl(input.relayUrl);
					const onChange = (routes: TailnetRoutes) => emit.next(routes);
					tailnetRouter.on("change", onChange);
					emit.next(tailnetRouter.current());
					return () => tailnetRouter.off("change", onChange);
				});
			}),
	});
};
