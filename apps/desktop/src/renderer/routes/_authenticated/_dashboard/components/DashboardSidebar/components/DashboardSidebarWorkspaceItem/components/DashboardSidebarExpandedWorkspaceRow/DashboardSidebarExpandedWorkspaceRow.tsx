import { Trans, useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import {
	type ComponentPropsWithoutRef,
	forwardRef,
	type KeyboardEventHandler,
	type MouseEventHandler,
	useEffect,
	useRef,
} from "react";
import { HiCheck, HiMiniXMark } from "react-icons/hi2";
import { LuArchive } from "react-icons/lu";
import { WorkspaceNameMarquee } from "renderer/components/WorkspaceNameMarquee";
import { useFocusVisible } from "renderer/hooks/useFocusVisible";
import { HotkeyLabel } from "renderer/hotkeys";
import { useDashboardSidebarWorkspacePorts } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarPortsProvider";
import { getStatusTooltip } from "renderer/screens/main/components/StatusIndicator";
import { RenameInput } from "renderer/screens/main/components/WorkspaceSidebar/RenameInput";
import { useInlineWorkspacePortsEnabled } from "renderer/stores/inline-workspace-ports";
import type { ActivePaneStatus } from "shared/tabs-types";
import type {
	DashboardSidebarWorkspace,
	DashboardSidebarWorkspaceIndentation,
} from "../../../../types";
import { DashboardSidebarWorkspaceQueuedBadge } from "../DashboardSidebarWorkspaceQueuedBadge";
import { DashboardSidebarOpenCloudHostGlyph } from "./components/DashboardSidebarOpenCloudHostGlyph";
import { DashboardSidebarPortsChip } from "./components/DashboardSidebarPortsChip";
import { DashboardSidebarRowEventBoundary } from "./components/DashboardSidebarRowEventBoundary";
import { DashboardSidebarTicketPill } from "./components/DashboardSidebarTicketPill";
import { DashboardSidebarWorkersToggle } from "./components/DashboardSidebarWorkersToggle";
import { DashboardSidebarWorkspaceChips } from "./components/DashboardSidebarWorkspaceChips";
import { DashboardSidebarWorkspaceHostGlyph } from "./components/DashboardSidebarWorkspaceHostGlyph";
import { DashboardSidebarWorkspaceLeadIndicator } from "./components/DashboardSidebarWorkspaceLeadIndicator";

interface DashboardSidebarExpandedWorkspaceRowProps
	extends ComponentPropsWithoutRef<"div"> {
	workspace: DashboardSidebarWorkspace;
	isActive: boolean;
	isRenaming: boolean;
	renameValue: string;
	shortcutLabel?: string;
	workspaceStatus?: ActivePaneStatus | null;
	isInSection?: boolean;
	indentation?: DashboardSidebarWorkspaceIndentation;
	isBulkSelectable?: boolean;
	isSelected?: boolean;
	/** Present when rendered in the Pinned section: shows the project avatar. */
	/** projectName is null for pinned project-less "session" workspaces. */
	pinnedContext?: { projectName: string | null; projectIconUrl: string | null };
	onClick?: MouseEventHandler<HTMLDivElement>;
	onKeyboardActivate?: KeyboardEventHandler<HTMLDivElement>;
	onWorkspaceChipsClick?: MouseEventHandler<HTMLDivElement>;
	onDoubleClick?: () => void;
	onCloseWorkspaceClick: () => void;
	onRemoveFromSidebarClick: () => void;
	onRenameValueChange: (value: string) => void;
	onSubmitRename: () => void;
	onCancelRename: () => void;
}

export const DashboardSidebarExpandedWorkspaceRow = forwardRef<
	HTMLDivElement,
	DashboardSidebarExpandedWorkspaceRowProps
>(
	(
		{
			workspace,
			isActive,
			isRenaming,
			renameValue,
			shortcutLabel,
			workspaceStatus = null,
			isInSection = false,
			indentation,
			isBulkSelectable = false,
			isSelected = false,
			pinnedContext,
			onClick,
			onKeyboardActivate,
			onWorkspaceChipsClick,
			onDoubleClick,
			onCloseWorkspaceClick,
			onRemoveFromSidebarClick,
			onRenameValueChange,
			onSubmitRename,
			onCancelRename,
			className,
			...props
		},
		ref,
	) => {
		const { t } = useLingui();
		const repoContext = pinnedContext ?? workspace.repoContext;
		const resolvedIndentation =
			indentation ?? (isInSection ? "grouped" : "workspace");
		const { hostType, hostIsOnline, name, branch, pendingTransaction } =
			workspace;
		const isPending = pendingTransaction?.type === "insert";
		const localRef = useRef<HTMLDivElement>(null);
		// Drives the name's hover-reveal for keyboard users: the row, not the
		// name span, is what's actually tabbable.
		const {
			isFocusVisible: isFocused,
			onFocus: handleRowFocus,
			onBlur: handleRowBlur,
		} = useFocusVisible();

		useEffect(() => {
			if (isActive) {
				localRef.current?.scrollIntoView({
					block: "nearest",
					behavior: "smooth",
				});
			}
		}, [isActive]);

		const creationStatusText = isPending ? t({ message: "Creating…" }) : null;
		const isCloudWorkspace = hostType === "cloud";
		const showsShortcut = Boolean(shortcutLabel) && !isPending && !isSelected;
		const closeLabel = isCloudWorkspace
			? t({ message: "Archive workspace" })
			: t({ message: "Delete workspace" });
		const inlinePortsEnabled = useInlineWorkspacePortsEnabled();
		const portGroup = useDashboardSidebarWorkspacePorts(workspace.id);
		const ports =
			inlinePortsEnabled && !isPending ? (portGroup?.ports ?? []) : [];
		const sandboxStatus = workspace.sandboxStatus;
		const sandboxLabel =
			sandboxStatus === "failed"
				? t({ message: "Sandbox stopped responding" })
				: sandboxStatus === "provisioning"
					? t({ message: "Creating the sandbox" })
					: null;
		const statusLabel =
			sandboxLabel ??
			(workspaceStatus && !isPending
				? getStatusTooltip(workspaceStatus)
				: null);
		const repoName = repoContext
			? (repoContext.projectName ?? t({ message: "Session" }))
			: null;
		const leadIndicator = (
			<DashboardSidebarWorkspaceLeadIndicator
				workspaceStatus={workspaceStatus}
				isCreatePending={isPending}
				sandboxStatus={sandboxStatus}
			/>
		);

		return (
			<div
				ref={(node) => {
					localRef.current = node;
					if (typeof ref === "function") ref(node);
					else if (ref) ref.current = node;
				}}
				className={cn(
					"relative mx-2 rounded-md text-left text-sm transition-colors",
					isActive && "bg-fill-selected",
					isSelected && "bg-fill-selected",
					onClick &&
						(isSelected
							? "hover:bg-fill-selected"
							: isActive
								? "hover:bg-fill-selected"
								: "hover:bg-fill-hover"),
					className,
				)}
				data-selected={isSelected || undefined}
				{...props}
			>
				{/* biome-ignore lint/a11y/useSemanticElements: The row contains nested action buttons, so it cannot be a native button. */}
				<div
					role="button"
					tabIndex={0}
					aria-disabled={isPending ? true : undefined}
					aria-pressed={isBulkSelectable ? isSelected : undefined}
					onClick={onClick}
					onKeyDown={(event) => {
						if (onClick && (event.key === "Enter" || event.key === " ")) {
							event.preventDefault();
							event.stopPropagation();
							onKeyboardActivate?.(event);
						}
					}}
					onDoubleClick={onDoubleClick}
					onFocus={handleRowFocus}
					onBlur={handleRowBlur}
					className={cn(
						"group relative flex h-7 w-full items-center pr-2",
						resolvedIndentation === "top-level"
							? "pl-2"
							: resolvedIndentation === "grouped"
								? "pl-10"
								: resolvedIndentation === "nested"
									? "pl-14"
									: "pl-6",
						onClick && "cursor-pointer",
					)}
				>
					{isSelected ? (
						<span className="mr-1 flex size-4 shrink-0 items-center justify-center text-foreground">
							<HiCheck className="size-3.5" />
						</span>
					) : workspace.workers ? (
						<span className="mr-1 flex size-4 shrink-0">
							<DashboardSidebarRowEventBoundary>
								<DashboardSidebarWorkersToggle
									masterId={workspace.id}
									workers={workspace.workers}
									part="chevron"
								/>
							</DashboardSidebarRowEventBoundary>
						</span>
					) : (
						<span className="mr-1 size-4 shrink-0" />
					)}

					{statusLabel || repoName ? (
						<Tooltip delayDuration={500}>
							<TooltipTrigger asChild>
								<span className="mr-1.5 flex size-4 shrink-0 items-center justify-center">
									{leadIndicator}
								</span>
							</TooltipTrigger>
							<TooltipContent side="right" sideOffset={8}>
								{statusLabel && (
									<p className="text-xs font-medium">{statusLabel}</p>
								)}
								{repoName && (
									<p className="text-xs text-muted-foreground">{repoName}</p>
								)}
							</TooltipContent>
						</Tooltip>
					) : (
						<span className="mr-1.5 flex size-4 shrink-0 items-center justify-center">
							{leadIndicator}
						</span>
					)}

					{!isPending && (
						<DashboardSidebarRowEventBoundary>
							<DashboardSidebarTicketPill workspaceId={workspace.id} />
						</DashboardSidebarRowEventBoundary>
					)}

					<div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5">
						{isRenaming ? (
							<RenameInput
								value={renameValue}
								onChange={onRenameValueChange}
								onSubmit={onSubmitRename}
								onCancel={onCancelRename}
								className={cn(
									"h-5 w-full -ml-1 border-none bg-transparent px-1 py-0 text-[13px] leading-tight outline-none",
								)}
							/>
						) : (
							<>
								<WorkspaceNameMarquee
									name={name || branch}
									prefix={
										pinnedContext
											? (pinnedContext.projectName ??
												t({
													message: "Session",
												}))
											: undefined
									}
									forceActive={isFocused}
									className={cn(
										"text-[13px] leading-tight transition-colors",
										isActive || isSelected
											? "text-foreground"
											: "text-foreground/80",
									)}
								/>
								{isSelected && (
									<span className="sr-only">
										<Trans>, selected</Trans>
									</span>
								)}
							</>
						)}

						<div className="col-start-2 row-start-1 flex h-5 shrink-0 items-center gap-2">
							{creationStatusText ? (
								<span className="text-[11px] text-muted-foreground">
									{creationStatusText}
								</span>
							) : (
								<DashboardSidebarWorkspaceQueuedBadge
									workspaceId={workspace.id}
								/>
							)}
							{workspace.workers?.isCollapsed && (
								<DashboardSidebarRowEventBoundary>
									<DashboardSidebarWorkersToggle
										masterId={workspace.id}
										workers={workspace.workers}
										part="summary"
									/>
								</DashboardSidebarRowEventBoundary>
							)}
							<div className="grid items-center justify-items-end [&>*]:col-start-1 [&>*]:row-start-1">
								{/* Not plain focus-within: a clicked row keeps focus, and the open cloud row's glyph must stay in view while it connects. */}
								<span
									className={cn(
										"flex",
										!isPending &&
											!isSelected &&
											"group-hover:invisible group-[:focus-within:not(:focus:not(:focus-visible))]:invisible",
										showsShortcut && "[[data-shortcut-hints]_&]:invisible",
									)}
								>
									{isCloudWorkspace && isActive ? (
										<DashboardSidebarOpenCloudHostGlyph
											workspaceId={workspace.id}
										/>
									) : (
										<DashboardSidebarWorkspaceHostGlyph
											hostType={hostType}
											hostIsOnline={hostIsOnline}
										/>
									)}
								</span>
								{!isPending && !isSelected && (
									<div
										className={cn(
											"hidden items-center justify-end gap-1.5 group-hover:flex group-[:focus-within:not(:focus:not(:focus-visible))]:flex",
											showsShortcut && "[[data-shortcut-hints]_&]:flex",
										)}
									>
										{shortcutLabel && (
											<span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
												{shortcutLabel}
											</span>
										)}
										<Tooltip delayDuration={300}>
											<TooltipTrigger asChild>
												<button
													type="button"
													onClick={(event) => {
														event.stopPropagation();
														onCloseWorkspaceClick();
													}}
													onKeyDown={(event) => {
														if (
															event.key === "Enter" ||
															event.key === " " ||
															event.key === "Spacebar"
														) {
															event.stopPropagation();
														}
													}}
													className="hidden size-5 items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground group-hover:flex group-[:focus-within:not(:focus:not(:focus-visible))]:flex"
													aria-label={closeLabel}
												>
													{isCloudWorkspace ? (
														<LuArchive className="size-3.5" />
													) : (
														<HiMiniXMark className="size-3.5" />
													)}
												</button>
											</TooltipTrigger>
											<TooltipContent side="top">
												<HotkeyLabel
													label={closeLabel}
													id={isActive ? "CLOSE_WORKSPACE" : undefined}
												/>
											</TooltipContent>
										</Tooltip>
									</div>
								)}
							</div>
							{ports.length > 0 && (
								<DashboardSidebarRowEventBoundary>
									<DashboardSidebarPortsChip ports={ports} />
								</DashboardSidebarRowEventBoundary>
							)}
						</div>
					</div>
				</div>
				{!isPending && (
					<DashboardSidebarWorkspaceChips
						workspaceId={workspace.id}
						isInSection={isInSection}
						indentation={resolvedIndentation}
						onClick={onWorkspaceChipsClick}
					/>
				)}
			</div>
		);
	},
);
