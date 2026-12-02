import { COMPOSITE_WEIGHTS } from "../constants.ts";
import type { CompositeWeights, RatingKey } from "../types.ts";
import type { CompositeRating, TeamCompositeRating } from "./types.ts";

type CompositeInfo = CompositeWeights<RatingKey>[string];

// COMPOSITE_WEIGHTS holds exactly the CompositeRating keys, which a test checks since its index signature cannot say so
export const playerComposites = (
	rate: (info: CompositeInfo) => number,
): Record<CompositeRating, number> =>
	Object.fromEntries(
		Object.entries(COMPOSITE_WEIGHTS).map(([key, info]) => [key, rate(info)]),
	) as Record<CompositeRating, number>;

// Empty until the GameSim constructor fields both lineups, which sets every key before anything reads one. The keys are not prefilled because their insertion order is part of the serialized result the golden digests pin
export const emptyTeamComposites = () =>
	({}) as Record<TeamCompositeRating, number>;
