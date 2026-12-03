import type { QuoteFrame } from "../schema.ts";
import { blunt, CLOSE, group, LATE, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(LATE, "dodge", false, [
		[
			"late.dodge.guarded.close.01",
			P,
			CLOSE,
			"[I'll leave it there|I'm going to leave it there].",
			blunt(),
		],
	]),
];
