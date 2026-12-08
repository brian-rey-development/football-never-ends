import g from "../../../util/g.ts";
import { estimatesOf, lastCompletedSeason } from "../coach/grades.ts";
import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "../kernel/attributes/engine.ts";
import type { CoachingExecutive } from "../kernel/roles.ts";

type Lean = "low" | "even" | "high";

export type Tendency = {
	kind: "fourthDown" | "youth" | "blitz";
	lean: Lean;
};

// An estimate within half a standard deviation of the norm reads as no lean either way
const LEAN_BAND = ATTRIBUTE_SPREAD / 2;

const SHOWN = {
	coach: [
		["fourthDown", "aggressiveness"],
		["youth", "youth"],
	],
	oc: [],
	dc: [["blitz", "blitzRate"]],
} as const;

const leanOf = (estimate: number): Lean => {
	if (Math.abs(estimate - ATTRIBUTE_CENTER) <= LEAN_BAND) {
		return "even";
	}
	return estimate > ATTRIBUTE_CENTER ? "high" : "low";
};

// How a coach decides, read from the same public estimate as his grades and told in words only
export const tendenciesOf = (coach: CoachingExecutive): Tendency[] => {
	const shown: readonly (readonly [Tendency["kind"], string])[] =
		SHOWN[coach.role];
	const estimates = estimatesOf(
		coach,
		shown.map(([, trait]) => trait),
		lastCompletedSeason(),
		g.get("scoutingSeed"),
	);
	return shown.map(([kind, trait]) => ({
		kind,
		lean: leanOf(estimates[trait]!),
	}));
};
