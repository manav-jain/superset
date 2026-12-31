import { Trans } from "@lingui/react/macro";
import { Plus } from "lucide-react-native";
import { Pressable, ScrollView } from "react-native";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { WorkspaceScope } from "@/screens/(authenticated)/(home)/home/stores/workspacesFilterStore";
import { CloudIcon } from "@/screens/(authenticated)/components/CloudIcon";
import { HostStatusDot } from "@/screens/(authenticated)/components/HostStatusDot";
import { Chip } from "./components/Chip";
import { CloudFilterChips } from "./components/CloudFilterChips";

interface ScopeBarProps {
	scope: WorkspaceScope;
	hostName: string | null;
	hostOnline: boolean;
	sortLabel: string | null;
	onPressScope: () => void;
	onPressSort: () => void;
	/** Set when no project header carries a "+" to start a session from. */
	onNewSession?: () => void;
}

/**
 * Names the scope the list is actually under. The host and sort were only ever
 * legible from inside the filter sheet, which is why a cold start never told
 * you which machine you were looking at. It holds during search too, because
 * search is scoped to the same place — matches elsewhere are offered as a tail
 * rather than silently mixed in.
 *
 * Cloud gets the cloud glyph rather than a status dot: a sandbox isn't a
 * machine of yours that can be asleep, and dressing it as one invites the
 * question of which computer it is.
 */
export function ScopeBar({
	scope,
	hostName,
	hostOnline,
	sortLabel,
	onPressScope,
	onPressSort,
	onNewSession,
}: ScopeBarProps) {
	const cloud = scope === "cloud";
	return (
		<ScrollView
			horizontal
			className="grow-0"
			showsHorizontalScrollIndicator={false}
			contentContainerClassName="flex-row items-center gap-2 px-4 pb-2 pt-1"
		>
			{cloud || hostName ? (
				<Chip
					label={cloud ? "Cloud" : (hostName ?? "")}
					leading={
						cloud ? (
							<Icon
								as={CloudIcon}
								className="text-muted-foreground size-3.5"
								strokeWidth={2}
							/>
						) : (
							<HostStatusDot isOnline={hostOnline} />
						)
					}
					onPress={onPressScope}
				/>
			) : null}
			{cloud ? <CloudFilterChips /> : null}
			{sortLabel ? <Chip label={sortLabel} onPress={onPressSort} /> : null}
			{onNewSession ? (
				<Pressable
					onPress={onNewSession}
					ph-label="scope-new-session"
					className="bg-secondary/60 flex-row items-center gap-1 rounded-full py-1.5 pl-2.5 pr-3 active:opacity-60"
				>
					<Icon as={Plus} className="text-muted-foreground size-3.5" />
					<Text className="text-foreground text-xs">
						<Trans>New session</Trans>
					</Text>
				</Pressable>
			) : null}
		</ScrollView>
	);
}
