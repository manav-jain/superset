import { useSession } from "@/lib/auth/client";
import { useDirectRoutesStore } from "@/lib/host/direct-routes";
import { needsPlan } from "./needsPlan";

export function useNeedsPlan(): boolean {
	const { data: session } = useSession();
	const addresses = useDirectRoutesStore((state) => state.addresses);
	return needsPlan(session, addresses);
}
