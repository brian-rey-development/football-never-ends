import type {
	CoachBackground,
	CoachTraits,
	DcBackground,
	DcTraits,
	OcBackground,
	OcTraits,
} from "./executiveTypes.ts";

export type StaffRole = "coach" | "oc" | "dc";

export type StaffBackground = CoachBackground | OcBackground | DcBackground;

type Skills = {
	coach: readonly (keyof CoachTraits)[];
	oc: readonly (keyof OcTraits)[];
	dc: readonly (keyof DcTraits)[];
};

// The skills with an effect on the field, which are the ones a front office grades, in the order screens list them. The rest are style or not yet in play
export const GRADED_SKILLS = {
	coach: ["development", "discipline", "talentEvaluation", "gameManagement"],
	oc: ["passingKnowledge", "rushingKnowledge", "qbDevelopment"],
	dc: [
		"passRushKnowledge",
		"coverageKnowledge",
		"runDefenseKnowledge",
		"playerDevelopment",
	],
} as const satisfies Skills;

export type GradedSkill = (typeof GRADED_SKILLS)[StaffRole][number];
