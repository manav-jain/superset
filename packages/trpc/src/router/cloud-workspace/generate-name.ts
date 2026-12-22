import Anthropic from "@anthropic-ai/sdk";
import { deriveWorkspaceTitleFromPrompt } from "@superset/shared/workspace-launch";
import { env } from "../../env";

/** Same instruction the local host names with, so both paths read alike. */
const INSTRUCTIONS =
	'You generate workspace titles: a lowercase kebab-case slug, 30 characters or less, 2-4 words, only a-z 0-9 and dashes, in English. Lead with the project or area, e.g. "plane-tracker-improvements" or "ultrahuman-login-fix". Never include a ticket id (like BACKEND-1191); the UI shows it separately. Return ONLY the title, nothing else.';

const MAX_PROMPT_CHARS = 4000;

/**
 * Names a cloud workspace from its prompt. The local path names on the device
 * using the user's own model credentials; a cloud workspace is created by the
 * API, which has none, so naming has to happen here or not at all.
 */
export async function generateCloudWorkspaceName(
	prompt: string,
): Promise<string | null> {
	const cleaned = prompt.replace(/\s+/g, " ").trim();
	if (!cleaned) return null;

	try {
		const anthropic = new Anthropic({ apiKey: env.SERVER_ANTHROPIC_API_KEY });
		const response = await anthropic.messages.create({
			model: "claude-haiku-4-5",
			max_tokens: 64,
			system: INSTRUCTIONS,
			// The prompt is data, not the request: passed bare, a prompt written
			// as an instruction ("Say hello, then list…") got answered instead
			// of titled.
			messages: [
				{
					role: "user",
					content: `Title this task.\n\n<task>\n${cleaned.slice(0, MAX_PROMPT_CHARS)}\n</task>`,
				},
			],
		});
		const generated = response.content
			.find((block): block is Anthropic.TextBlock => block.type === "text")
			?.text.replace(/\s+/g, " ")
			.replace(/^["']|["']$/g, "")
			.trim();
		// A sentence is a reply, not a title; fall through to the derived one.
		// The instruction asks for 20 characters; twice that is the tolerance
		// before a long answer is treated as a reply too.
		if (generated && generated.length <= 40 && !generated.endsWith("."))
			return generated;
	} catch (error) {
		console.error("[cloud-workspace] name generation failed", error);
	}

	return deriveWorkspaceTitleFromPrompt(cleaned) || null;
}
