import type { ExecutiveTraits } from "../../common/executiveTypes.ts";
import { type TeamTraits } from "../../worker/core/executive/index.ts";
import {
	NEUTRAL_TRAITS,
	traitsToKnobs,
} from "../../worker/core/executive/testing/internals.ts";

export const teamTraitsOf = (
	traits: ExecutiveTraits = NEUTRAL_TRAITS,
	draftedByGm = false,
): TeamTraits => ({
	knobs: traitsToKnobs(traits),
	draftedByGm: () => draftedByGm,
});
