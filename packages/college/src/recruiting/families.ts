import type { Rng } from "@fne/kernel";
import type { CollegeFamily } from "../types.ts";
import type { Position } from "@fne/football";

export const FAMILY_KEYS = [
	"airRaid",
	"spread",
	"proStyle",
	"powerRun",
	"option",
] as const satisfies readonly CollegeFamily[];

export type Family = CollegeFamily;

type FamilyPreset = {
	name: string;
	// Log-odds added to the engine's choice between pass and run
	passLean: number;
	fourthDown: number;
	recruitWeights: Partial<Record<Position, number>>;
};

// Added to every program's lean. With the family leans alone the league passed on 0.509 of its plays over three league seeds, against 0.497 in the public data.
export const BASE_PASS_LEAN = -0.04;

// The engine reads this as a shift in log-odds around the league's own behavior, so zero is neutral
const NEUTRAL_FOURTH_DOWN = 0;

// First values around the engine spike of the design, which matched the real spread of pass share with a lean of mean -0.1 and deviation 0.36. The Games plan calibrates them.
export const FAMILIES: Record<Family, FamilyPreset> = {
	airRaid: {
		name: "Air raid",
		passLean: 0.4,
		fourthDown: NEUTRAL_FOURTH_DOWN,
		recruitWeights: { QB: 1.2, WR: 1.15, RB: 0.9, TE: 0.9 },
	},
	spread: {
		name: "Spread",
		passLean: 0.1,
		fourthDown: NEUTRAL_FOURTH_DOWN,
		recruitWeights: { QB: 1.1, WR: 1.08, TE: 0.95 },
	},
	proStyle: {
		name: "Pro style",
		passLean: -0.1,
		fourthDown: NEUTRAL_FOURTH_DOWN,
		recruitWeights: { QB: 1.05, TE: 1.1, OL: 1.05 },
	},
	powerRun: {
		name: "Power run",
		passLean: -0.5,
		fourthDown: NEUTRAL_FOURTH_DOWN,
		recruitWeights: { RB: 1.15, OL: 1.12, TE: 1.05, QB: 0.92, WR: 0.92 },
	},
	option: {
		name: "Option",
		passLean: -1.7,
		fourthDown: NEUTRAL_FOURTH_DOWN,
		recruitWeights: { RB: 1.2, OL: 1.05, QB: 0.85, WR: 0.8 },
	},
};

export const drawFamily = (rng: Rng, prior: Record<Family, number>): Family => {
	const roll = rng();
	let reached = 0;
	for (const key of FAMILY_KEYS) {
		reached += prior[key];
		if (roll < reached) {
			return key;
		}
	}
	return FAMILY_KEYS.at(-1)!;
};
