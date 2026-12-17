import { open } from "node:fs/promises";

type ReadLines = (
	lines: string[],
	/** Tool calls whose result has not been seen yet; kept between scans. */
	pendingToolUseIds: Set<string>,
) => Promise<void>;

/**
 * Feeds agent transcripts (JSONL) to a reader, only the lines appended since
 * its last scan. The first scan after a host start reads the whole file.
 */
export class TranscriptTail {
	private readonly scans = new Map<
		string,
		{ offset: number; pendingToolUseIds: Set<string>; running: Promise<void> }
	>();

	scan(transcriptPath: string, readLines: ReadLines): Promise<void> {
		const scan = this.scans.get(transcriptPath) ?? {
			offset: 0,
			pendingToolUseIds: new Set<string>(),
			running: Promise.resolve(),
		};
		this.scans.set(transcriptPath, scan);
		const run = scan.running.then(async () => {
			const file = await open(transcriptPath, "r");
			let chunk: Buffer;
			try {
				const { size } = await file.stat();
				if (size < scan.offset) scan.offset = 0;
				chunk = Buffer.alloc(size - scan.offset);
				await file.read(chunk, 0, chunk.length, scan.offset);
			} finally {
				await file.close();
			}
			const end = chunk.lastIndexOf(10);
			if (end === -1) return;
			scan.offset += end + 1;
			await readLines(
				chunk.subarray(0, end).toString("utf8").split("\n"),
				scan.pendingToolUseIds,
			);
		});
		scan.running = run.catch(() => undefined);
		return run;
	}
}
