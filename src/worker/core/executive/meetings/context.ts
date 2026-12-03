import type {
	BudgetExpense,
	MeetingRequest,
	MeetingCoachCase,
} from "../../../../common/meetingsTypes.ts";
import type {
	CoachExecutive,
	Executive,
	TrainingFocus,
} from "../../../../common/executiveTypes.ts";
import type { OwnerMood } from "../../../../common/types/messages.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import type { Team } from "../../../../common/types/team.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import { recordText, type RecordLine } from "../hooks/facts.ts";
import { loadTeamContext, type TeamContext } from "../hooks/teamContext.ts";
import { effectivePlan } from "../coach/training.ts";
import { isCoach } from "../kernel/roles.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import type { BlockContext } from "./blocks.ts";
import { loadCoachCase, winPctOf } from "./coachCase.ts";
import { ordinalWord } from "./phrases.ts";
import type { MeetingContext } from "./resolve.ts";
import { rosterShare, stanceOf } from "./stance.ts";
import { openTenureOf, openTenureOn } from "../kernel/tenure.ts";

// Early results are too thin to judge a team by, so a few games in the record is still last season's
const MIN_GAMES_FOR_CURRENT = 4;
// A player this young or younger is a prospect a coach could play more
const YOUNG_MAX_AGE = 24;

const gamesOf = (r: RecordLine) => r.won + r.lost + (r.tied ?? 0);

const shareOf = (r: RecordLine) => (r.won + (r.tied ?? 0) / 2) / gamesOf(r);

const winShare = (
	current: RecordLine | undefined,
	last: RecordLine | undefined,
) => {
	if (current !== undefined && gamesOf(current) >= MIN_GAMES_FOR_CURRENT) {
		return shareOf(current);
	}
	return last !== undefined && gamesOf(last) > 0 ? shareOf(last) : undefined;
};

const rankWord = (levels: readonly number[], mine: number) =>
	ordinalWord(1 + levels.filter((level) => level > mine).length);

const EXPENSES: readonly BudgetExpense[] = ["coaching", "facilities"];

const expenseRanks = (teams: readonly Team[], mine: Team) =>
	Object.fromEntries(
		EXPENSES.map((expense) => [
			expense,
			rankWord(
				teams.filter((t) => !t.disabled).map((t) => t.budget[expense]),
				mine.budget[expense],
			),
		]),
	) as Record<BudgetExpense, string>;

const nameOf = (p: Player) => `${p.firstName} ${p.lastName}`;

const roster = (tid: number) =>
	idb.cache.players.indexGetAll("playersByTid", tid);

const byValue = (players: readonly Player[]) =>
	players.toSorted((a, b) => b.value - a.value);

const youngPlayerOf = async (tid: number, pid: number | undefined) => {
	const players = await roster(tid);
	if (pid !== undefined) {
		return players.find((p) => p.pid === pid);
	}
	const season = g.get("season");
	return byValue(players).find((p) => season - p.born.year <= YOUNG_MAX_AGE);
};

const asked = async (gm: Executive, pid: number | undefined) => {
	const open = openTenureOf(gm);
	if (open === undefined || pid === undefined) {
		return undefined;
	}
	const players = byValue(await roster(open.tid));
	const rank = players.findIndex((p) => p.pid === pid);
	if (rank < 0 || gm.role !== "gm") {
		return undefined;
	}
	return {
		player: players[rank]!,
		stance: stanceOf(rosterShare(rank, players.length), gm.traits.endowment),
	};
};

const coachOfTeam = async (tid: number) =>
	(await idb.cache.executives.getAll())
		.filter(isCoach)
		.find((c) => openTenureOn(c, tid) !== undefined);

const rivalRegion = async (person: Executive) => {
	const tid = openTenureOf(person)?.tid;
	return tid === undefined
		? undefined
		: (await idb.cache.teams.get(tid))?.region;
};

const optional = <K extends string, V>(key: K, value: V | undefined) =>
	value === undefined ? {} : { [key]: value };

export type LoadedWorld = {
	ctx: MeetingContext;
	currentFocus: TrainingFocus | undefined;
};

const recordFact = (record: RecordLine | undefined) =>
	record !== undefined && gamesOf(record) > 0 ? recordText(record) : undefined;

const moodTotal = (mood: OwnerMood | undefined) =>
	mood === undefined ? undefined : mood.money + mood.playoffs + mood.wins;

const userSeasonRow = (tid: number) =>
	idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		tid,
		g.get("season"),
	]);

type Subjects = {
	coach: CoachExecutive | undefined;
	coachCase: MeetingCoachCase | undefined;
	young: Player | undefined;
	asked: Awaited<ReturnType<typeof asked>>;
};

const peopleFor = async (
	person: Executive,
	userTid: number,
	pid: number | undefined,
) => ({
	young:
		person.role === "coach" ? await youngPlayerOf(userTid, pid) : undefined,
	asked: person.role === "gm" ? await asked(person, pid) : undefined,
});

const subjectsFor = async (
	person: Executive,
	userTid: number,
	pid: number | undefined,
): Promise<Subjects> => {
	const coach = await coachOfTeam(userTid);
	return {
		coach,
		coachCase:
			person.role === "owner" && coach !== undefined
				? await loadCoachCase(coach, userTid)
				: undefined,
		...(await peopleFor(person, userTid, pid)),
	};
};

const lineFactsOf = async (
	person: Executive,
	team: Team,
	teamContext: TeamContext,
	subjects: Subjects,
) => {
	const shown = subjects.asked?.player ?? subjects.young;
	return {
		team: team.region,
		...optional(
			"rival",
			person.role === "gm" ? await rivalRegion(person) : undefined,
		),
		...optional("coach", subjects.coach?.lastName),
		...optional("player", shown === undefined ? undefined : nameOf(shown)),
		...optional("record", recordFact(teamContext.current)),
		...optional("lastRecord", recordFact(teamContext.lastSeason)),
	};
};

const blockFor = (
	team: Team,
	phase: Phase,
	subjects: Subjects,
): BlockContext => ({
	phase,
	budgetOn: g.get("budget"),
	budgetLevels: {
		coaching: team.budget.coaching,
		facilities: team.budget.facilities,
	},
	noPressure: g.get("godMode") || g.get("season") < g.get("gracePeriodEnd"),
	hasYoungPlayer: subjects.young !== undefined,
	hasCoach: subjects.coach !== undefined,
	...optional("coachCase", subjects.coachCase),
});

export const loadMeetingContext = async (
	person: Executive,
	request?: Pick<MeetingRequest, "topic" | "pid">,
): Promise<LoadedWorld | undefined> => {
	const userTid = g.get("userTid");
	const phase = actualPhase();
	const team = await idb.cache.teams.get(userTid);
	const teamContext = await loadTeamContext(userTid, phase);
	if (team === undefined || teamContext === undefined) {
		return undefined;
	}
	const subjects = await subjectsFor(person, userTid, request?.pid);
	const shown = subjects.asked?.player ?? subjects.young;
	const ctx: MeetingContext = {
		seed: g.get("scoutingSeed"),
		season: g.get("season"),
		week: teamContext.week,
		phase,
		facts: {
			...optional(
				"winPct",
				winShare(teamContext.current, teamContext.lastSeason),
			),
			...optional(
				"coachWinPct",
				subjects.coachCase && winPctOf(subjects.coachCase),
			),
			...optional(
				"ownerMood",
				moodTotal((await userSeasonRow(userTid))?.ownerMood),
			),
		},
		lineFacts: await lineFactsOf(person, team, teamContext, subjects),
		block: blockFor(team, phase, subjects),
		expenseRanks: expenseRanks(await idb.cache.teams.getAll(), team),
		...optional("stance", subjects.asked?.stance),
		...optional("playerPid", shown?.pid),
	};
	const staff = (await loadStaffContext()).forTeam(team.tid);
	return { ctx, currentFocus: effectivePlan(team, staff).focus };
};

export const ownerMoodTotal = async () =>
	moodTotal((await userSeasonRow(g.get("userTid")))?.ownerMood);
