import type {
	CoachExecutive,
	Executive,
	OwnerExecutive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { isCoach, isOwner } from "../kernel/roles.ts";
import { openTenureOf } from "../kernel/tenure.ts";
export type StaffPlan = {
	// People whose team left the league, with that tenure closed at the mark
	closed: Executive[];
	ownerTids: number[];
	coachTids: number[];
};

type PlanInput = {
	people: readonly Executive[];
	teams: readonly { tid: number; disabled?: boolean }[];
	at: TenureMark;
	userTids?: readonly number[];
	spectator?: boolean;
	// Hire for a user's team that waits for its coach as well, as the deadline before the regular season does
	fillUserVacancies?: boolean;
};

const closeAt = <P extends Executive>(person: P, at: TenureMark): P => ({
	...person,
	tenures: person.tenures.map((tenure) =>
		tenure.end === undefined ? { ...tenure, end: at } : tenure,
	),
});

// Unlike GMs, every active team has an owner and a head coach, the user's included
const missingTids = (
	staffed: readonly (OwnerExecutive | CoachExecutive)[],
	activeTids: ReadonlySet<number>,
) => {
	const filled = new Set(staffed.map((p) => openTenureOf(p)?.tid));
	return [...activeTids]
		.filter((tid) => !filled.has(tid))
		.toSorted((a, b) => a - b);
};

// A user's team that had a head coach and lost him waits for the user to hire the next one. A team that never had one, or one no user runs, is filled like the others.
const waitsForUser = (
	input: PlanInput,
	coaches: readonly CoachExecutive[],
	tid: number,
) =>
	!input.fillUserVacancies &&
	input.spectator !== true &&
	(input.userTids ?? []).includes(tid) &&
	coaches.some((coach) => coach.tenures.some((t) => t.tid === tid));

export const planStaff = (input: PlanInput): StaffPlan => {
	const { people, teams, at } = input;
	const activeTids = new Set(
		teams.filter((t) => !t.disabled).map((t) => t.tid),
	);
	const employed = people.filter(
		(p) => (isOwner(p) || isCoach(p)) && openTenureOf(p) !== undefined,
	) as (OwnerExecutive | CoachExecutive)[];
	const stranded = employed.filter(
		(p) => !activeTids.has(openTenureOf(p)!.tid),
	);
	const staying = employed.filter((p) => activeTids.has(openTenureOf(p)!.tid));
	return {
		closed: stranded.map((p) => closeAt(p, at)),
		ownerTids: missingTids(staying.filter(isOwner), activeTids),
		coachTids: missingTids(staying.filter(isCoach), activeTids).filter(
			(tid) => !waitsForUser(input, people.filter(isCoach), tid),
		),
	};
};
