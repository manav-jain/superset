import { useLingui } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { posthog } from "@/lib/posthog";
import {
	SORT_OPTIONS,
	useWorkspacesFilterStore,
} from "@/screens/(authenticated)/(home)/home/stores/workspacesFilterStore";
import { useWorkspaceScope } from "@/screens/(authenticated)/(home)/hooks/useWorkspaceScope";
import { ListRow } from "@/screens/(authenticated)/components/ListRow";
import { ListRowCheck } from "@/screens/(authenticated)/components/ListRowCheck";

export function SortFilterScreen() {
	const { t } = useLingui();
	const router = useRouter();
	const isHostScope = useWorkspaceScope() === "host";
	const groupByRepo = useWorkspacesFilterStore((store) => store.groupByRepo);
	const toggleGroupByRepo = useWorkspacesFilterStore(
		(store) => store.toggleGroupByRepo,
	);
	const sort = useWorkspacesFilterStore((store) => store.sort);
	const setSort = useWorkspacesFilterStore((store) => store.setSort);

	return (
		<View className="bg-background flex-1 px-6">
			{SORT_OPTIONS.map((option, index) => (
				<ListRow
					key={option.value}
					label={i18n._(option.label)}
					trailing={<ListRowCheck visible={option.value === sort} />}
					onPress={() => {
						setSort(option.value);
						posthog.capture("filter_applied", {
							filter: "sort",
							value: option.value,
						});
						router.back();
					}}
					isLast={!isHostScope && index === SORT_OPTIONS.length - 1}
				/>
			))}
			{isHostScope ? (
				<ListRow
					label={t({ message: "Group by repo" })}
					trailing={<ListRowCheck visible={groupByRepo} />}
					onPress={toggleGroupByRepo}
					isLast
				/>
			) : null}
		</View>
	);
}
