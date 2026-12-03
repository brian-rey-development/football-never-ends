import type { QuoteFrame } from "../schema.ts";
import { blunt, CLOSE, group, LATE, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(LATE, "praisePlayer", true, [
		[
			"late.praise.candid.close.01",
			P,
			CLOSE,
			"Proud of [them|that group]. Not satisfied. Proud, though.",
			blunt(),
		],
	]),
];
