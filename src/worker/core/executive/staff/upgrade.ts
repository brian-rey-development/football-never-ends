import type {
	CoachExecutive,
	CoachTraits,
} from "../../../../common/executiveTypes.ts";
import { COACH_ADDED_KEYS } from "../kernel/coachSpec.ts";
import {
	drawAddedCoachTraits,
	recenter,
	RECENTER_MIN_BATCH,
} from "./generate.ts";

const VERSION = 2;

const isOutdated = (coach: CoachExecutive) =>
	(coach.traits.version as number) < VERSION;

const upgrade = (coach: CoachExecutive, seed: number): CoachExecutive => ({
	...coach,
	traits: {
		...(coach.traits as Omit<CoachTraits, "version">),
		...drawAddedCoachTraits(seed, coach.eid, coach.archetype),
		version: VERSION,
	},
});

// The coaches saved before version 2, with their old values kept and the new ones drawn and centered as a founding batch would be
export const upgradeCoaches = (
	coaches: readonly CoachExecutive[],
	seed: number,
): CoachExecutive[] => {
	const upgraded = coaches
		.filter(isOutdated)
		.map((coach) => upgrade(coach, seed));
	const current = coaches.filter((coach) => !isOutdated(coach));
	return upgraded.length < RECENTER_MIN_BATCH
		? upgraded
		: recenter(COACH_ADDED_KEYS, upgraded, current);
};
