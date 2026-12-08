import type {
	CoachBackground,
	CoachExecutive,
	CoachScheme,
	CoordinatorExecutive,
	Executive,
	OwnerExecutive,
	OwnerObjective,
	OwnerPlanTerm,
} from "../../../../common/executiveTypes.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";
import type {
	MeetingOptions,
	MeetingRow,
} from "../../../../common/meetingsTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { gradesAmong } from "../coach/career.ts";
import type { StaffGrades } from "../coach/grades.ts";
import { loadHistory, loadOptions } from "../meetings/meetings.ts";
import { activePlanTerm } from "../owner/plan.ts";
import { youngStartsOf } from "../owner/seasonFacts.ts";
import { tendenciesOf, type Tendency } from "./tendencies.ts";
import { isCoach, isDc, isOc, isOwner } from "../kernel/roles.ts";
import {
	jobRecord,
	loadJobSeasons,
	type JobRecord,
} from "../kernel/jobRecord.ts";
import { openTenureOn } from "../kernel/tenure.ts";
import getPayroll from "../../team/getPayroll.ts";

type StaffPerson = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GameAttributesLeague["gender"];
	born: { year: number };
	since: number;
};
type Assessed = {
	grades: StaffGrades | undefined;
	gradedAmong: number;
	tendencies: Tendency[];
};

export type StaffCoach = StaffPerson &
	Assessed & {
		background: CoachBackground;
		scheme: CoachScheme;
		job: JobRecord;
	};

export type StaffMeetings = {
	options: MeetingOptions;
	history: MeetingRow[];
};

export type StaffObjectives = {
	list: OwnerObjective[];
	won: number;
	lost: number;
	tied: number;
	numGames: number;
	playoffRoundsWon: number;
	numPlayoffRounds: number;
	payroll: number;
	salaryCap: number;
	// The season's profit so far, in millions of dollars
	profit: number;
	youngStarts: number;
	// The keepPlayer pids still on the team
	onTeam: number[];
};

const THOUSANDS_PER_MILLION = 1000;

const personOf = (person: Executive, tid: number): StaffPerson => ({
	eid: person.eid,
	firstName: person.firstName,
	lastName: person.lastName,
	gender: person.gender,
	born: { year: person.born.year },
	since: openTenureOn(person, tid)?.start.season ?? g.get("season"),
});

export const staffOf = async (tid: number) => {
	const people = await idb.cache.executives.getAll();
	return {
		owner: people.filter(isOwner).find((p) => openTenureOn(p, tid)),
		coach: people.filter(isCoach).find((p) => openTenureOn(p, tid)),
		oc: people.filter(isOc).find((p) => openTenureOn(p, tid)),
		dc: people.filter(isDc).find((p) => openTenureOn(p, tid)),
	};
};

const assessmentOf = async (
	person: CoachExecutive | CoordinatorExecutive,
): Promise<Assessed> => {
	const graded = await gradesAmong(person.eid);
	return {
		grades: graded?.grades,
		gradedAmong: graded?.field ?? 0,
		tendencies: tendenciesOf(person),
	};
};

export const publicCoordinator = async <P extends CoordinatorExecutive>(
	coordinator: P,
	tid: number,
): Promise<StaffPerson & Assessed & { scheme: P["scheme"] }> => ({
	...personOf(coordinator, tid),
	...(await assessmentOf(coordinator)),
	scheme: coordinator.scheme,
});

export const publicOwner = (owner: OwnerExecutive, tid: number) => ({
	...personOf(owner, tid),
	background: owner.background,
});

export const publicCoach = async (
	coach: CoachExecutive,
	tid: number,
): Promise<StaffCoach> => {
	const tenure = openTenureOn(coach, tid);
	const tenures = tenure ? [tenure] : [];
	return {
		...personOf(coach, tid),
		...(await assessmentOf(coach)),
		background: coach.background,
		scheme: { ...coach.scheme },
		job: jobRecord(tenures, await loadJobSeasons(tenures), g.get("season")),
	};
};

export const meetingsWith = async (
	eid: number,
): Promise<StaffMeetings | undefined> => {
	const options = await loadOptions(eid);
	return options && { options, history: await loadHistory(eid) };
};

const seasonRow = (tid: number, season: number) =>
	idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [tid, season]);

const sumOf = (amounts: Record<string, number>) =>
	Object.values(amounts).reduce((total, amount) => total + amount, 0);

// Revenues and expenses are kept in thousands of dollars, the profit is shown in millions like a team season's
const profitOf = (row: TeamSeason) =>
	(sumOf(row.revenues) - sumOf(row.expenses)) / THOUSANDS_PER_MILLION;

const keptPids = async (tid: number, list: readonly OwnerObjective[]) => {
	const wanted = list.flatMap((o) => (o.kind === "keepPlayer" ? [o.pid] : []));
	if (wanted.length === 0) {
		return [];
	}
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return wanted.filter((pid) => players.some((p) => p.pid === pid));
};

export const objectivesOf = async (
	row: TeamSeason | undefined,
): Promise<StaffObjectives | undefined> => {
	if (!row?.ownerObjectives?.length) {
		return undefined;
	}
	const list = row.ownerObjectives.map((o) => ({ ...o }));
	return {
		list,
		won: row.won,
		lost: row.lost,
		tied: row.tied,
		numGames: g.get("numGames"),
		playoffRoundsWon: row.playoffRoundsWon,
		numPlayoffRounds: g.get("numGamesPlayoffSeries", "current").length,
		payroll: await getPayroll(row.tid),
		salaryCap: g.get("salaryCap"),
		profit: profitOf(row),
		youngStarts: list.some((o) => o.kind === "youngStarts")
			? await youngStartsOf(row.tid, row.season)
			: 0,
		onTeam: await keptPids(row.tid, list),
	};
};

// The plan the owner agreed to that covers this season, with the seasons it runs through
export const planOf = (
	tid: number,
	season: number,
): Promise<OwnerPlanTerm | undefined> => activePlanTerm(tid, season);

export const currentSeasonRow = (tid: number) =>
	seasonRow(tid, g.get("season"));
