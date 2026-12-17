import type { ReactNode } from "react";
import { LuTicket } from "react-icons/lu";

export function TicketsEmpty({
	title,
	children,
}: {
	title: ReactNode;
	children?: ReactNode;
}) {
	return (
		<div className="flex w-full flex-col items-center gap-1.5 px-4 py-8 text-center">
			<LuTicket className="size-5 text-muted-foreground" />
			<p className="text-xs font-medium">{title}</p>
			{children && (
				<p className="text-[11px] text-muted-foreground">{children}</p>
			)}
		</div>
	);
}
