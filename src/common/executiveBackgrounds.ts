import type { ExecutiveBackground } from "./executiveTypes.ts";

// The five original backgrounds are also the families. A family sets the voice
// lean and which archetypes favor a background, so a new background only has to
// pick the family it sounds like.
export type BackgroundFamily = Extract<
	ExecutiveBackground,
	| "collegeScouting"
	| "capologist"
	| "formerPlayer"
	| "analytics"
	| "assistantGm"
>;

export const BACKGROUND_FAMILY: Record<ExecutiveBackground, BackgroundFamily> =
	{
		collegeScouting: "collegeScouting",
		areaScout: "collegeScouting",
		nationalScout: "collegeScouting",
		proScouting: "collegeScouting",
		scoutingCoordinator: "collegeScouting",
		capologist: "capologist",
		capAnalyst: "capologist",
		contractNegotiator: "capologist",
		teamAttorney: "capologist",
		formerPlayer: "formerPlayer",
		formerQuarterback: "formerPlayer",
		formerLineman: "formerPlayer",
		formerLinebacker: "formerPlayer",
		formerDefensiveBack: "formerPlayer",
		analytics: "analytics",
		dataScientist: "analytics",
		researchDirector: "analytics",
		footballAnalyst: "analytics",
		assistantGm: "assistantGm",
		playerPersonnel: "assistantGm",
		footballOperations: "assistantGm",
		positionCoach: "assistantGm",
		assistantPersonnelDirector: "assistantGm",
	};

export const BACKGROUNDS = Object.keys(
	BACKGROUND_FAMILY,
) as ExecutiveBackground[];

// 23 backgrounds at two each cover 46 teams, so a 32 team league never has to repeat one more than twice
export const MAX_BACKGROUND_OWNERS = 2;
