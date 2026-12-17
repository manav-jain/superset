import { afterEach, expect, test } from "bun:test";
import { cleanup, renderHook } from "@testing-library/react";
import { PLATFORM } from "renderer/hotkeys/registry";
import { useShortcutHints } from "./useShortcutHints";

afterEach(cleanup);

const HELD =
	PLATFORM === "mac" ? { metaKey: true } : { ctrlKey: true, shiftKey: true };
const shown = () =>
	document.documentElement.hasAttribute("data-shortcut-hints");

test("shows hints while the modifier is held, and drops them when the window loses focus", () => {
	renderHook(() => useShortcutHints());
	window.dispatchEvent(new KeyboardEvent("keydown", HELD));
	expect(shown()).toBe(true);
	window.dispatchEvent(new KeyboardEvent("keyup"));
	expect(shown()).toBe(false);

	window.dispatchEvent(new KeyboardEvent("keydown", HELD));
	window.dispatchEvent(new Event("blur"));
	expect(shown()).toBe(false);
});
