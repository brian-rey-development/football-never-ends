import { choice, shuffle } from "../../../common/random.ts";
import g from "../../util/g.ts";
import realSchedules from "./realSchedules.json";
import { assertDefined } from "../../../common/utils.ts";
import { ALL_STAR_GAME_TIDS, TRADE_DEADLINE_TIDS } from "@fne/football";

const NUM_CONFS = 2;
const NUM_DIVS_PER_CONF = 4;
const NUM_TEAMS_PER_DIV = 4;
const NUM_GAMES = 17;
const NUM_GAMES_CONF = 6;
const NUM_GAMES_DIV = 6;

type RealSchedules = {
	schedules: {
		day: number;
		matchups: number[][];
	}[][];
	teamInfos: Record<string, number[]>;
};

type TeamInput = {
	seasonAttrs: {
		cid: number;
		did: number;
	};
	tid: number;
};

type TidLookups = {
	cids: number[];
	didsByCid: Record<number, number[]>;
	tidsByDid: Record<number, number[]>;
};

const matchesRealScheduleSettings = () => {
	return (
		g.get("numGames") === NUM_GAMES &&
		g.get("numGamesConf") === NUM_GAMES_CONF &&
		g.get("numGamesDiv") === NUM_GAMES_DIV
	);
};

const countDivisions = (teamsInput: TeamInput[]) => {
	const didsByCidMap = new Map<number, Set<number>>();
	const numTeamsByDid = new Map<number, number>();
	for (const t of teamsInput) {
		const { cid, did } = t.seasonAttrs;

		const divs = didsByCidMap.get(cid) ?? new Set();
		divs.add(did);
		didsByCidMap.set(cid, divs);

		const numTeams = numTeamsByDid.get(did) ?? 0;
		numTeamsByDid.set(did, numTeams + 1);
	}
	return { didsByCidMap, numTeamsByDid };
};

const hasRealScheduleStructure = (
	didsByCidMap: Map<number, Set<number>>,
	numTeamsByDid: Map<number, number>,
) => {
	return !(
		didsByCidMap.size !== NUM_CONFS ||
		Array.from(didsByCidMap.values()).some(
			(dids) => dids.size !== NUM_DIVS_PER_CONF,
		) ||
		Array.from(numTeamsByDid.values()).some(
			(numTeams) => numTeams !== NUM_TEAMS_PER_DIV,
		)
	);
};

const groupTidsByDid = (teams: { tid: number; did: number }[]) => {
	const tidsByDid: Record<number, number[]> = {};
	for (const { did, tid } of teams) {
		tidsByDid[did] ??= [];
		tidsByDid[did].push(tid);
	}
	return tidsByDid;
};

// Randomize order of cid/did/tid lookup into teamInfos
const buildTidLookups = (
	teamsInput: TeamInput[],
	didsByCidMap: Map<number, Set<number>>,
): TidLookups => {
	const teams = teamsInput.map((t) => ({
		tid: t.tid,
		cid: t.seasonAttrs.cid,
		did: t.seasonAttrs.did,
	}));
	shuffle(teams);
	const cids = Array.from(didsByCidMap.keys());
	shuffle(cids);
	const didsByCid: Record<number, number[]> = {};
	for (const [cid, didsSet] of didsByCidMap) {
		const dids = Array.from(didsSet);
		shuffle(dids);
		didsByCid[cid] = dids;
	}
	return { cids, didsByCid, tidsByDid: groupTidsByDid(teams) };
};

// Add trade deadline and All-Star Game - do it here rather than in newSchedule so we can put it neatly in between days
const getSpecialGameDays = (numDays: number) => {
	let tradeDeadlineDay;
	let allStarGameDay;
	const tradeDeadline = g.get("tradeDeadline");
	const allStarGame = g.get("allStarGame");
	if (tradeDeadline < 1) {
		tradeDeadlineDay = Math.round(tradeDeadline * numDays) + 1;
	}
	if (allStarGame !== null && allStarGame >= 0) {
		allStarGameDay = Math.round(allStarGame * numDays) + 1;
	}
	return { tradeDeadlineDay, allStarGameDay };
};

const teamInfoToTid = (
	teamInfo: number[],
	{ cids, didsByCid, tidsByDid }: TidLookups,
) => {
	const [indexConf, indexWithinConf, indexWithinDiv] = teamInfo;
	const cid = cids[indexConf!]!;
	const did = didsByCid[cid]![indexWithinConf!]!;
	return tidsByDid[did]![indexWithinDiv!]!;
};

type ScheduleDay = RealSchedules["schedules"][number][number];

const toTidMatchup = (
	matchup: number[],
	teamInfos: RealSchedules["teamInfos"],
	lookups: TidLookups,
) =>
	matchup.map((teamInfosIndex) => {
		const teamInfo = teamInfos[teamInfosIndex];
		assertDefined(teamInfo);
		return teamInfoToTid(teamInfo, lookups);
	}) as [number, number];

type SpecialDays = ReturnType<typeof getSpecialGameDays>;

// Trade deadline and All-Star Game go in between days
const getSpecialGames = (day: number, special: SpecialDays) => {
	const games: [number, number][] = [];
	if (day === special.tradeDeadlineDay) {
		games.push([...TRADE_DEADLINE_TIDS]);
	}
	if (day === special.allStarGameDay) {
		games.push([...ALL_STAR_GAME_TIDS]);
	}
	return games;
};

// In case All-Star Game is after the last day. Trade deadline doesn't matter at this point so leave it out.
const isAllStarGameAfterLastDay = (
	schedule: ScheduleDay[],
	{ allStarGameDay }: SpecialDays,
) =>
	allStarGameDay !== undefined &&
	!schedule.some(({ day }) => day === allStarGameDay);

const scheduleToTids = (
	schedule: ScheduleDay[],
	teamInfos: RealSchedules["teamInfos"],
	lookups: TidLookups,
) => {
	const special = getSpecialGameDays(schedule.length);
	const tids = schedule.flatMap(({ day, matchups }) => [
		...getSpecialGames(day, special),
		...matchups.map((matchup) => toTidMatchup(matchup, teamInfos, lookups)),
	]);

	if (isAllStarGameAfterLastDay(schedule, special)) {
		tids.push([...ALL_STAR_GAME_TIDS]);
	}

	return tids;
};

export const getRealSchedule = (teamsInput: TeamInput[]) => {
	if (!matchesRealScheduleSettings()) {
		return;
	}

	const { didsByCidMap, numTeamsByDid } = countDivisions(teamsInput);

	if (!hasRealScheduleStructure(didsByCidMap, numTeamsByDid)) {
		return;
	}

	const { schedules, teamInfos }: RealSchedules = realSchedules;

	const schedule = choice(schedules);

	const lookups = buildTidLookups(teamsInput, didsByCidMap);

	return scheduleToTids(schedule, teamInfos, lookups);
};
