import { Avatar, AvatarFallback, AvatarImage } from "@superset/ui/avatar";
import type { TicketDetail } from "../../types";

export function TicketPersonLabel({
	person,
}: {
	person: TicketDetail["assignees"][number];
}) {
	return (
		<span className="flex min-w-0 items-center gap-1.5">
			<Avatar className="size-4 rounded-full">
				<AvatarImage
					src={person.avatarUrl ?? undefined}
					referrerPolicy="no-referrer"
					alt=""
				/>
				<AvatarFallback className="text-[8px]">
					{person.name.slice(0, 1).toUpperCase()}
				</AvatarFallback>
			</Avatar>
			<span className="truncate">{person.name}</span>
		</span>
	);
}
