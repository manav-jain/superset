import { describe, expect, test } from "bun:test";
import { pickSidebarTicket, shortTicketId } from "./pickSidebarTicket";

const ticket = (
	identifier: string,
	source: "branch" | "session" | "manual",
) => ({
	identifier,
	title: identifier,
	url: `https://t/${identifier}`,
	source,
});

describe("pickSidebarTicket", () => {
	test("prefers the branch's ticket over linked and mentioned ones", () => {
		expect(
			pickSidebarTicket([
				ticket("BACKEND-1", "session"),
				ticket("BACKEND-2", "manual"),
				ticket("BACKEND-1191", "branch"),
			])?.shortId,
		).toBe("B-1191");
	});

	test("returns null without tickets", () => {
		expect(pickSidebarTicket([])).toBeNull();
	});

	test("shortens each board's prefix to its first letter", () => {
		expect(shortTicketId("BACKEND-1820")).toBe("B-1820");
		expect(shortTicketId("FRONTEND-42")).toBe("F-42");
	});

	test("keeps a prefix of three letters or fewer whole", () => {
		expect(shortTicketId("UH-12")).toBe("UH-12");
	});
});
