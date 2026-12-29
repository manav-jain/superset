import { useLingui } from "@lingui/react/macro";
import { prompt } from "@superset/alert-prompt";
import { useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/hooks/useTheme";
import {
	addDirectAddress,
	parseTailnetAddress,
	removeDirectAddress,
	useDirectRoutesStore,
} from "@/lib/host/direct-routes";
import { ListRow } from "@/screens/(authenticated)/components/ListRow";
import { SettingsSection } from "@/screens/(authenticated)/settings/components/SettingsSection";

export function TailscaleSection() {
	const { t } = useLingui();
	const theme = useTheme();
	const queryClient = useQueryClient();
	const addresses = useDirectRoutesStore((state) => state.addresses);
	const reachable = useDirectRoutesStore((state) => state.reachable);

	const recheckHosts = () =>
		queryClient.invalidateQueries({ queryKey: ["hosts-presence"] });

	const handleAdd = async () => {
		const input = await prompt({
			title: t({ message: "Add a computer" }),
			message: t({
				message:
					"Enter the address shown under Settings → Remote Access on that computer.",
			}),
			placeholder: "my-mac.tailnet.ts.net",
			confirmText: t({ message: "Add" }),
		});
		if (!input?.trim()) return;
		const address = parseTailnetAddress(input);
		if (!address) {
			Alert.alert(
				t({ message: "Not a Tailscale address" }),
				t({ message: "Use the computer's full name, which ends in .ts.net." }),
			);
			return;
		}
		addDirectAddress(address);
		await recheckHosts();
	};

	const handleRemove = (address: string) => {
		Alert.alert(t({ message: "Remove this address?" }), address, [
			{ style: "cancel", text: t({ message: "Cancel" }) },
			{
				style: "destructive",
				text: t({ message: "Remove" }),
				onPress: () => {
					removeDirectAddress(address);
					void recheckHosts();
				},
			},
		]);
	};

	return (
		<SettingsSection label={t({ message: "Direct over Tailscale" })}>
			{addresses.map((address) => (
				<ListRow
					key={address}
					label={address}
					onPress={() => handleRemove(address)}
					trailing={
						<Text className="text-sm" style={{ color: theme.mutedForeground }}>
							{reachable[address]
								? t({ message: "Connected" })
								: t({ message: "Not reachable" })}
						</Text>
					}
				/>
			))}
			<ListRow
				label={t({ message: "Add a computer" })}
				subtitle={t({
					message:
						"Connect without the relay when this device and the computer are both on Tailscale.",
				})}
				subtitleLines={3}
				onPress={() => void handleAdd()}
				isLast
			/>
		</SettingsSection>
	);
}
