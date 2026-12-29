import type { SidebarTicket } from "@superset/shared/workspace-ticket";
import { Pressable } from "react-native";
import { Text } from "@/components/ui/text";
import { openUrl } from "@/lib/open-url";

export function TicketPill({ ticket }: { ticket: SidebarTicket }) {
	return (
		<Pressable
			accessibilityRole="link"
			accessibilityLabel={`${ticket.identifier}, ${ticket.title}`}
			className="bg-secondary rounded px-1.5 py-0.5 active:opacity-60"
			hitSlop={8}
			onPress={() => openUrl(ticket.url)}
			ph-label="workspace-row-ticket"
		>
			<Text className="text-muted-foreground font-mono text-[11px]">
				{ticket.shortId}
			</Text>
		</Pressable>
	);
}
