import type { RosterSlot } from "./roster.ts";
import { gradeOf, type Grade } from "./scoutingGrades.ts";

export type StarterGrade = Grade | undefined;

// Graded like a player, as the gap between the starters' average and the league's average starter
export const starterGrade = (slot: RosterSlot): StarterGrade =>
	slot.ownStarterOvr === undefined || slot.starterOvr === undefined
		? undefined
		: gradeOf(
				{
					est: slot.ownStarterOvr,
					lo: slot.ownStarterOvr,
					hi: slot.ownStarterOvr,
				},
				slot.starterOvr,
			);

const NEED_GRADES: Grade[] = ["D", "F"];

export const missingStarters = (slot: RosterSlot) =>
	Math.max(0, slot.starters - slot.count);

// A need is a starting lineup the roster can't fill or whose starters grade below average; backups are not counted because an offseason roster is short everywhere
export const isNeed = (slot: RosterSlot) => {
	const grade = starterGrade(slot);
	return (
		missingStarters(slot) > 0 ||
		(grade !== undefined && NEED_GRADES.includes(grade))
	);
};

const gapToLeague = (slot: RosterSlot) =>
	(slot.ownStarterOvr ?? 0) - (slot.starterOvr ?? 0);

// Missing starters first, then the widest gap to the league's starters
export const rosterNeeds = (slots: RosterSlot[]) =>
	slots
		.filter(isNeed)
		.toSorted(
			(a, b) =>
				missingStarters(b) - missingStarters(a) ||
				gapToLeague(a) - gapToLeague(b),
		)
		.map((slot) => slot.pos);
