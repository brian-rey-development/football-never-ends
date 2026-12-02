export const PASS_LOCATIONS = ["left", "middle", "right"] as const;

export const RUN_LANES = [
	"leftEnd",
	"leftTackle",
	"leftGuard",
	"middle",
	"rightGuard",
	"rightTackle",
	"rightEnd",
] as const;

export const PASS_OUTCOMES = [
	"complete",
	"incomplete",
	"interception",
] as const;

export const RUN_KINDS = ["designed", "scramble"] as const;

export type PassOutcome = (typeof PASS_OUTCOMES)[number];

export type PassLocationRates = readonly (readonly (readonly number[])[])[];

// Indexed by run kind, then run class (stuffed, normal, breakaway)
export type RunLaneRates = readonly (readonly (readonly number[])[])[];
