import type { QuoteFrame } from "../schema.ts";
import { blunt, CLOSE, group, LATE, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(LATE, "praisePlayer", true, [
		[
			"late.praise.candid.close.01",
			P,
			CLOSE,
			"I'm proud of [the way they've competed|how that group has competed]. We've still got work to do.",
			blunt(),
		],
	]),
];
