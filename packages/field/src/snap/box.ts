import type { Entity, ScrimPlay } from "../types.ts";
import type { SnapSetup } from "./types.ts";

const HEAVY_SAFETY_DEPTH = 7;
const LIGHT_LINEBACKER_DEPTH = 6;
const LINEBACKERS = [4, 5];
const STRONG_SAFETY = 10;

const setDepth = (e: Entity, play: ScrimPlay, depth: number) => {
	e.pre!.x = play.los + depth * play.d;
	e.rel!.f = depth;
};

export const applyBox = (
	defense: Entity[],
	play: ScrimPlay,
	box: SnapSetup["box"],
	blitz: readonly number[] = [],
) => {
	if (box === "heavy") {
		const safety = defense[STRONG_SAFETY]!;
		setDepth(safety, play, Math.min(safety.rel!.f, HEAVY_SAFETY_DEPTH));
	}
	if (box === "light") {
		for (const slot of LINEBACKERS.filter((s) => !blitz.includes(s))) {
			const backer = defense[slot]!;
			setDepth(backer, play, Math.max(backer.rel!.f, LIGHT_LINEBACKER_DEPTH));
		}
	}
};
