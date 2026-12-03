export type TraitMode = "drawn" | "neutral" | "off" | "extreme";

let traitMode: TraitMode = "drawn";

// A test and harness hook, never persisted
export const getTraitMode = () => traitMode;

/** @internal test and harness switch */
export const setTraitMode = (mode: TraitMode) => {
	traitMode = mode;
};
