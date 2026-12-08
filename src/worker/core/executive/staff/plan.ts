import type {
	CoachExecutive,
	CoordinatorExecutive,
	Executive,
	OwnerExecutive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { isCoach, isCoordinator, isOwner } from "../kernel/roles.ts";
import { compareMarks, openTenureOf } from "../kernel/tenure.ts";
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

const activeTidsOf = (teams: PlanInput["teams"]) =>
	new Set(teams.filter((t) => !t.disabled).map((t) => t.tid));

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
	const activeTids = activeTidsOf(teams);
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

const COORDINATOR_ROLES = ["oc", "dc"] as const;

export type CoordinatorOpening = {
	tid: number;
	role: CoordinatorExecutive["role"];
	head: CoachExecutive;
	start: TenureMark;
};

export type CoordinatorPlan = {
	// Coordinators whose head coach is gone, with that tenure closed at the mark
	closed: CoordinatorExecutive[];
	openings: CoordinatorOpening[];
};

const headsByTid = (input: PlanInput) => {
	const activeTids = activeTidsOf(input.teams);
	return new Map(
		input.people.filter(isCoach).flatMap((coach) => {
			const tid = openTenureOf(coach)?.tid;
			return tid !== undefined && activeTids.has(tid)
				? [[tid, coach] as const]
				: [];
		}),
	);
};

// A coordinator who replaces one under the same head coach starts now, and a first one came with the coach
const startUnder = (
	input: PlanInput,
	role: CoordinatorExecutive["role"],
	tid: number,
	head: CoachExecutive,
) => {
	const since = openTenureOf(head)!.start;
	const replaces = input.people.some(
		(p) =>
			p.role === role &&
			p.tenures.some(
				(t) =>
					t.tid === tid &&
					t.hcEid === head.eid &&
					compareMarks(t.start, since) >= 0,
			),
	);
	return replaces ? input.at : since;
};

const openingsFor = (
	input: PlanInput,
	heads: ReadonlyMap<number, CoachExecutive>,
	filled: ReadonlySet<string>,
): CoordinatorOpening[] =>
	[...heads]
		.toSorted(([a], [b]) => a - b)
		.flatMap(([tid, head]) =>
			COORDINATOR_ROLES.filter((role) => !filled.has(`${tid} ${role}`)).map(
				(role) => ({
					tid,
					role,
					head,
					start: startUnder(input, role, tid, head),
				}),
			),
		);

// Every active team with a head coach has one coordinator of each role who came with that coach
export const planCoordinators = (input: PlanInput): CoordinatorPlan => {
	const heads = headsByTid(input);
	const employed = input.people
		.filter(isCoordinator)
		.filter((p) => openTenureOf(p) !== undefined);
	const stays = (p: CoordinatorExecutive) => {
		const { tid, hcEid } = openTenureOf(p)!;
		return hcEid !== undefined && heads.get(tid)?.eid === hcEid;
	};
	const filled = new Set(
		employed.filter(stays).map((p) => `${openTenureOf(p)!.tid} ${p.role}`),
	);
	return {
		closed: employed.filter((p) => !stays(p)).map((p) => closeAt(p, input.at)),
		openings: openingsFor(input, heads, filled),
	};
};
