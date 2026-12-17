import { CommentBody } from "renderer/components/CommentBody";

/**
 * Tracker HTML through the markdown renderer, which sanitizes it. The wrapper
 * and the escaped newlines keep it one HTML block, so nothing in it is read as
 * markdown: a block needs a block tag first and ends at a blank line.
 */
export function TicketHtml({ html }: { html: string }) {
	return (
		<div className="[&_.comment-pane-markdown]:bg-transparent! [&_article_div>:last-child]:mb-0! [&_:is(li,td,th)>p]:mb-0! [&_li:has(>input)]:flex [&_li:has(>input)]:gap-2">
			<CommentBody
				body={`<div>${html.trim().replace(/\r?\n/g, "&#10;")}</div>`}
			/>
		</div>
	);
}
