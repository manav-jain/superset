/** A saved Tailscale computer is reached without the paid relay. */
export function needsPlan(
	session: { session: { plan?: string | null } } | null | undefined,
	directAddresses: string[],
): boolean {
	return !!session && !session.session.plan && directAddresses.length === 0;
}
