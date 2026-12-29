import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Label } from "@superset/ui/label";
import { toast } from "@superset/ui/sonner";
import { Switch } from "@superset/ui/switch";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { HighlightText } from "renderer/routes/_authenticated/settings/components/HighlightText";
import { useSettingsSearchQuery } from "renderer/stores/settings-state";

const STATUS_POLL_MS = 5_000;

export function TailscaleAccessSection() {
	const { t } = useLingui();
	const searchQuery = useSettingsSearchQuery();
	const utils = electronTrpc.useUtils();
	const { data: access } = electronTrpc.tailnet.getAccess.useQuery(undefined, {
		refetchInterval: STATUS_POLL_MS,
	});
	const setAccess = electronTrpc.tailnet.setAccess.useMutation({
		onSuccess: (next) => utils.tailnet.getAccess.setData(undefined, next),
		onError: (error) => toast.error(errorMessage(error)),
	});

	const address = access?.address;

	return (
		<div className="flex items-start justify-between gap-6">
			<div className="space-y-1 flex-1">
				<Label htmlFor="tailscale-access" className="text-sm font-medium">
					<HighlightText
						text={t({ message: "Allow direct access over Tailscale" })}
						query={searchQuery}
					/>
				</Label>
				<p className="text-xs text-muted-foreground">
					<Trans>
						Your other devices connect straight to this one, without the relay.
						Both must use the same Tailscale login and the same Paradev
						organization.
					</Trans>
				</p>
				{access?.state === "listening" && (
					<p className="text-xs text-muted-foreground">
						<Trans>
							Reachable at{" "}
							<span className="font-mono select-text">{address}</span>
						</Trans>
					</p>
				)}
				{access?.state === "tailscale-unavailable" && (
					<p className="text-xs text-destructive">
						<Trans>Tailscale is not connected on this device.</Trans>
					</p>
				)}
				{access?.state === "failed" && (
					<p className="text-xs text-destructive">
						<Trans>
							Could not listen on the Tailscale address. Another copy of the app
							may be using it.
						</Trans>
					</p>
				)}
			</div>
			<Switch
				id="tailscale-access"
				checked={access?.enabled ?? false}
				onCheckedChange={(enabled) => setAccess.mutate({ enabled })}
				disabled={!access || setAccess.isPending}
			/>
		</div>
	);
}
