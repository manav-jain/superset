import { useEffect } from "react";
import { PLATFORM } from "renderer/hotkeys/registry";

/**
 * Marks the document while the workspace-jump modifier is held, so rows can
 * show their number with CSS alone and none of them re-renders on a key press.
 */
export function useShortcutHints() {
	useEffect(() => {
		const root = document.documentElement;
		const clear = () => root.removeAttribute("data-shortcut-hints");
		const sync = (event: KeyboardEvent) => {
			const held =
				PLATFORM === "mac" ? event.metaKey : event.ctrlKey && event.shiftKey;
			root.toggleAttribute("data-shortcut-hints", held);
		};
		window.addEventListener("keydown", sync, true);
		window.addEventListener("keyup", sync, true);
		window.addEventListener("blur", clear);
		return () => {
			window.removeEventListener("keydown", sync, true);
			window.removeEventListener("keyup", sync, true);
			window.removeEventListener("blur", clear);
			clear();
		};
	}, []);
}
