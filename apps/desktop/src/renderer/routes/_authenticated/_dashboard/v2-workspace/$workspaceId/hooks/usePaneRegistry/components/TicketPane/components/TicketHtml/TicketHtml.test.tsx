import { afterEach, expect, test } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { TicketHtml } from "./TicketHtml";

afterEach(cleanup);

test("shows tracker HTML as written, not as markdown, and without scripts", () => {
	const { container } = render(
		<TicketHtml
			html={
				'<strong>Run</strong> *this*<pre><code>a\n\n# b</code></pre><ul><li>x</li></ul><script>window.bad = 1</script><img src="x" onerror="bad()">'
			}
		/>,
	);
	expect(container.querySelector("strong")?.textContent).toBe("Run");
	expect(container.querySelector("em, h1")).toBeNull();
	expect(container.querySelector("pre")?.textContent).toContain("a\n\n# b");
	expect(container.querySelector("li")?.textContent).toBe("x");
	expect(container.querySelector("script, [onerror]")).toBeNull();
});
