import { useLingui } from "@lingui/react/macro";
import type { SidebarTicket } from "@superset/shared/workspace-ticket";
import { useRouter } from "expo-router";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type {
	HostWorkspaceItem,
	HostWorkspacesCacheOps,
} from "@/hooks/useHostWorkspaces";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import { AgentMark } from "@/screens/(authenticated)/(home)/new-session/agent";
import { usePinnedWorkspacesStore } from "@/screens/(authenticated)/stores/pinnedWorkspacesStore";
import type {
	TerminalAttention,
	TerminalRowData,
} from "../../hooks/useHostTerminals";
import { useCollapsedMastersStore } from "../../stores/collapsedMastersStore";
import type { NestedRow } from "../../utils/nestWorkers";
import { TicketPill } from "./components/TicketPill";
import { WorkspaceRowMenu } from "./components/WorkspaceRowMenu";
import { WorkspaceStatusMark } from "./components/WorkspaceStatusMark";
import { useWorkspaceRowActions } from "./hooks/useWorkspaceRowActions";

const MAX_SESSION_MARKS = 3;
const ROW_INDENT = 16;
const WORKER_INDENT = 20;

export function WorkspaceRow({
	workspace,
	cache,
	attention,
	sessions,
	onCopied,
	card = false,
	depth = 0,
	workers = null,
	workersAttention = null,
	ticket,
	repoName,
}: {
	workspace: HostWorkspaceItem;
	cache: HostWorkspacesCacheOps;
	attention?: TerminalAttention | null;
	sessions: TerminalRowData[];
	/** Copy ID landed on the pasteboard; the screen shows its "Copied" notice. */
	onCopied: () => void;
	/** A cell of Home's wide grid rather than a row indented under its project. */
	card?: boolean;
	/** How many masters this worker sits under. */
	depth?: number;
	workers?: NestedRow<HostWorkspaceItem>["workers"];
	/** The hidden workers' most urgent status, so one that needs you still shows. */
	workersAttention?: TerminalAttention | null;
	ticket?: SidebarTicket;
	/** Set when no section header names the repo. */
	repoName?: string;
}) {
	const { t } = useLingui();
	const router = useRouter();
	const theme = useTheme();
	const {
		renameWorkspace,
		deleteWorkspace,
		copyId,
		shareWorkspace,
		isUnread,
		toggleUnread,
	} = useWorkspaceRowActions(workspace, cache, sessions, undefined, onCopied);
	// A manual mark reads as `review` — desktop's rollup ranks it lowest, so
	// any live status the sessions are reporting keeps the slot.
	const rowAttention = attention ?? (isUnread ? "review" : null);
	const pinned = usePinnedWorkspacesStore(
		(state) => workspace.id in state.pinnedAt,
	);
	const togglePin = usePinnedWorkspacesStore((state) => state.togglePin);
	const toggleWorkers = useCollapsedMastersStore((state) => state.toggle);
	const branch = workspace.branch === workspace.name ? null : workspace.branch;
	const subtitle = [repoName, branch].filter(Boolean).join(" · ");

	return (
		<WorkspaceRowMenu
			canRename
			canDelete
			isCloud={false}
			isUnread={isUnread}
			onToggleUnread={toggleUnread}
			pinned={pinned}
			onTogglePin={() => togglePin(workspace.id)}
			onRename={() => void renameWorkspace()}
			onDelete={deleteWorkspace}
			onCopyId={copyId}
			onShare={shareWorkspace}
		>
			{/* Default press behavior on purpose: the system context-menu lift
			    owns the hold animation, and custom press feedback fights it. */}
			<Pressable
				className={cn(
					"bg-background flex-row items-center gap-3 rounded-xl pr-3",
					card ? "py-3 pl-1" : "py-2",
				)}
				style={
					card ? undefined : { paddingLeft: ROW_INDENT + depth * WORKER_INDENT }
				}
				onPress={() =>
					router.push(`/(authenticated)/workspace/${workspace.id}`)
				}
				ph-label="workspace-row"
			>
				<View className="flex-row items-center">
					{workers ? (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={
								workers.collapsed
									? t({ message: "Expand" })
									: t({ message: "Collapse" })
							}
							accessibilityState={{ expanded: !workers.collapsed }}
							className="size-6 items-center justify-center active:opacity-60"
							hitSlop={8}
							onPress={() => toggleWorkers(workspace.id)}
							ph-label="workspace-row-workers"
						>
							<Icon
								as={workers.collapsed ? ChevronRight : ChevronDown}
								className="text-muted-foreground size-3.5"
								strokeWidth={2.5}
							/>
						</Pressable>
					) : (
						<View className="size-6" />
					)}
					<View className="size-6 items-center justify-center">
						<WorkspaceStatusMark attention={rowAttention} />
					</View>
				</View>
				<View className="flex-1">
					<View className="flex-row items-center gap-1.5">
						{ticket ? <TicketPill ticket={ticket} /> : null}
						<Text className="shrink font-medium text-[15px]" numberOfLines={1}>
							{workspace.name}
						</Text>
					</View>
					{subtitle ? (
						<Text className="text-muted-foreground text-xs" numberOfLines={1}>
							{subtitle}
						</Text>
					) : null}
				</View>
				{workers?.collapsed ? (
					<View className="flex-row items-center gap-1.5">
						{workersAttention ? (
							<WorkspaceStatusMark attention={workersAttention} />
						) : null}
						<Text className="text-muted-foreground font-mono text-[13px]">
							{workers.ids.length}
						</Text>
					</View>
				) : null}
				{sessions.length > 0 ? (
					// Overlapping avatar-style stack — stays ~fixed-width as sessions
					// grow instead of eating the row.
					<View className="flex-row items-center">
						{sessions.slice(0, MAX_SESSION_MARKS).map((session, index) => (
							<View
								key={session.terminalId}
								className={cn(
									"bg-secondary size-6 items-center justify-center rounded-full",
									index > 0 && "-ml-2",
								)}
							>
								<AgentMark
									agentId={session.agentId ?? ""}
									size={12}
									color={theme.mutedForeground}
								/>
							</View>
						))}
						{sessions.length > MAX_SESSION_MARKS ? (
							<Text className="text-muted-foreground pl-1 text-[11px]">
								+{sessions.length - MAX_SESSION_MARKS}
							</Text>
						) : null}
					</View>
				) : null}
			</Pressable>
		</WorkspaceRowMenu>
	);
}
