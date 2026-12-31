import { View } from "react-native";
import { AsciiSpinner } from "@/screens/(authenticated)/components/AsciiSpinner";
import { PingDot } from "@/screens/(authenticated)/components/PingDot";
import type { TerminalAttention } from "../../../../hooks/useHostTerminals";

export function WorkspaceStatusMark({
	attention,
}: {
	attention: TerminalAttention | null;
}) {
	switch (attention) {
		case "working":
			return <AsciiSpinner />;
		case "permission":
			return <PingDot color="#eab308" size={8} />;
		case "failed":
			return <PingDot color="#ef4444" size={8} />;
		case "review":
			return <View className="size-2 rounded-full bg-green-500" />;
		default:
			return <View className="bg-muted-foreground/50 size-1.5 rounded-full" />;
	}
}
