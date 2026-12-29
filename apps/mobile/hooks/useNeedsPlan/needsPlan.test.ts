import { expect, it } from "bun:test";
import { needsPlan } from "./needsPlan";

const free = { session: { plan: null } };
const pro = { session: { plan: "pro" } };

it("asks a free account for a plan until it saves a Tailscale computer", () => {
	expect(needsPlan(free, [])).toBe(true);
	expect(needsPlan(free, ["mac.example.ts.net"])).toBe(false);
});

it("never asks a paid or signed-out account", () => {
	expect(needsPlan(pro, [])).toBe(false);
	expect(needsPlan(null, [])).toBe(false);
});
