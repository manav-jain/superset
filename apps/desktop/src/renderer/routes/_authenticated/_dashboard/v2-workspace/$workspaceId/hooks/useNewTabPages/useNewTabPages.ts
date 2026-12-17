import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { pagesListInput } from "renderer/routes/_authenticated/_dashboard/utils/pagesListInput";

const PAGE_LIMIT = 4;
const REFRESH_MS = 60_000;

export function useNewTabPages(workspaceId: string) {
	const pages = cloudTrpc.page.listPaginated.useQuery(
		pagesListInput({ workspaceId, limit: PAGE_LIMIT }),
		{ staleTime: REFRESH_MS, refetchInterval: REFRESH_MS },
	);
	return pages.data?.items.slice(0, PAGE_LIMIT) ?? [];
}

export type NewTabPages = ReturnType<typeof useNewTabPages>;
