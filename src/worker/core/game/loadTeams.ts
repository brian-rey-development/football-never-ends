import { isFuzzDisabled } from "../scouting/estimate/fuzz.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import type { AllStars } from "../../../common/types/allStar.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { TrainingPlan } from "../../../common/executiveTypes.ts";
import { PHASE } from "../../../common/constants.ts";
import {
	COMPOSITE_WEIGHTS,
	ALL_STAR_GAME_TIDS,
	isAllStarTid,
} from "@fne/football";
import { PUBLIC_TID } from "@fne/football/scouting";
import type {
	CompositeRating,
	PlayerGameSim,
	TeamGameSim,
} from "@fne/football/sim";
import playThroughInjuriesFactor from "../../../common/playThroughInjuriesFactor.ts";
import { assertDefined } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import {
	NEUTRAL_GAME_EFFECTS,
	coachGameEffects,
	compositeFactorList,
	penaltyFactor,
	scaleOvrs,
} from "../executive/coach/index.ts";
import {
	effectivePlan,
	injuryFactor as trainingInjuryFactor,
} from "../executive/coach/index.ts";
import { loadStaffContext } from "../executive/coach/index.ts";
import type { LoadedPlayer, LoadedTeam } from "./types.ts";
import { compositeRating } from "@fne/football";
import finalize from "../allStar/finalize.ts";
import getOrCreate from "../allStar/getOrCreate.ts";
import { formatAll } from "../player/format/index.ts";
import playerStatsFn from "../player/stats.ts";
import { getUserEstimate } from "../scouting/estimate/levels.ts";
import { loadUserScoutingLevel } from "../scouting/estimate/levels.ts";
import hasTies from "../season/hasTies.ts";
import genDepth from "../team/genDepth.ts";
import teamOvr from "../team/ovr.ts";
import teamStatsFn from "../team/stats.ts";
import { getActualPlayThroughInjuries } from "./playThroughInjuries.ts";
import { SKIP_PLAYER_STATS } from "../player/stats.ts";

// Is this a game 6/7 (generalized to other playoff series lengths than 7)
let playerStats: Record<string, number | number[]>;
let teamStats: Record<string, number | number[]>;

const SEASON_STATS_KEYS = [
	"pssTD",
	"rusTD",
	"recTD",
	"defSk",
	"fmb",
	"defInt",
	"pssInt",
	"krTD",
	"prTD",
	"defFmbFrc",
] as const;

const NEUTRAL_COACH = {
	effects: NEUTRAL_GAME_EFFECTS,
	injuryFactor: 1,
	penaltyFactor: 1,
};

// A pro team's head coach: what he does to the game, how often his team is flagged and what his training camps do to injuries. Neutral and off leagues, All-Star and exhibition teams (no league cache) and other sports get the neutral answer.
const getCoachEffects = async (
	teamInput: { tid: number; training?: TrainingPlan },
	allStarGame: boolean,
) => {
	if (allStarGame || local.exhibitionGamePlayers) {
		return NEUTRAL_COACH;
	}
	const staff = (await loadStaffContext()).forTeam(teamInput.tid);
	return {
		effects: coachGameEffects(staff.coachTraits, staff.scheme),
		injuryFactor: trainingInjuryFactor(effectivePlan(teamInput, staff)),
		penaltyFactor: penaltyFactor(staff.coachTraits.discipline),
	};
};

type TeamInput = {
	tid: number;
	playThroughInjuries: [number, number];
	depth?: unknown;
	training?: TrainingPlan;
};

type TeamSeasonInput = {
	won: number;
	lost: number;
	tied: number;
	otl: number;
	cid: number;
	did: number;
};

type SeasonStatsByPid = Map<
	number,
	Partial<Record<(typeof SEASON_STATS_KEYS)[number], number>>
>;

type PlayerLoadContext = {
	season: number;
	playThroughInjuries: number;
	compositeWeights: [string, (typeof COMPOSITE_WEIGHTS)[CompositeRating]][];
	compositeFactors: number[];
	coach: Awaited<ReturnType<typeof getCoachEffects>>;
	seasonStatsByPid: SeasonStatsByPid;
	isAiTeam: boolean;
};

const buildPlayerStatTemplate = () =>
	Object.fromEntries([
		...playerStatsFn.raw
			.filter((key) => !SKIP_PLAYER_STATS.has(key) && !key.startsWith("opp"))
			.map((key) => [key, 0]),

		// Placeholders, replaced with a new array for each player below. Including them here avoids adding new properties to the object, which is slow
		...(playerStatsFn.byPos ?? []).map((key) => [key, []]),
	]);

// Same idea as playerStats
const buildTeamStatTemplate = () =>
	Object.fromEntries([
		...teamStatsFn.raw
			.filter((key) => !key.startsWith("opp"))
			.map((key) => [key, 0]),

		// ba is still recorded as a player stat for some reason, but not a team stat, so we need to add it here so it gets tracked for the box score correctly
		["pts", 0],
		["ptsQtrs", []],
		...(teamStatsFn.byPos ?? [])
			.filter((key) => !key.startsWith("opp"))
			.map((key) => [key, []]),
	]);

const initStatTemplates = () => {
	if (!playerStats) {
		playerStats = buildPlayerStatTemplate();
	}

	if (!teamStats) {
		teamStats = buildTeamStatTemplate();
	}
};

const toOvrPlayer = (p: Player) => {
	const ratings = last(p.ratings);
	const estimate = getUserEstimate(p, ratings, { intervals: false });
	return {
		pid: p.pid,
		injury: p.injury,
		value: p.value,
		ratings: {
			ovr: estimate.ovr,
			ovrs: estimate.ovrs,
			pos: ratings.pos,
		},
	};
};

// Injury-adjusted ovr
const getInjuryAdjustedOvr = (
	players: Player[],
	actualPlayThroughInjuries: [number, number],
	playoffs: boolean,
) =>
	teamOvr(players.map(toOvrPlayer), {
		accountForInjuredPlayers: {
			numDaysInFuture: 0,
			playThroughInjuries: actualPlayThroughInjuries,
		},
		playoffs,
	});

const loadSeasonStatsByPid = async (
	players: Player[],
	allStarGame: boolean,
): Promise<SeasonStatsByPid> => {
	// Only look at regular season stats for All-Star Game, in case All-Star Game is in playoffs
	const regularSeason = allStarGame || g.get("phase") < PHASE.PLAYOFFS;
	const rows = await formatAll(players, {
		attrs: ["pid"],
		stats: SEASON_STATS_KEYS,
		season: g.get("season"),
		seasonType: regularSeason ? "regularSeason" : "playoffs",
		mergeStats: "totOnly",
	});
	return new Map(rows.map((p) => [p.pid, p.stats]));
};

// These use the same formulas as the skill definitions in player.skills!
const buildCompositeRatings = (
	rating: Player["ratings"][number],
	injuryFactor: number,
	{ compositeWeights, compositeFactors }: PlayerLoadContext,
) =>
	Object.fromEntries(
		compositeWeights.map(([k, weightInfo], i) => [
			k,
			compositeRating(rating, weightInfo.ratings, weightInfo.weights) *
				injuryFactor *
				compositeFactors[i]!,
		]),
	) as Record<CompositeRating, number>;

const buildSeasonStats = (pid: number, seasonStatsByPid: SeasonStatsByPid) => {
	const pSeasonStats = seasonStatsByPid.get(pid);
	return Object.fromEntries(
		SEASON_STATS_KEYS.map((key) => [key, pSeasonStats?.[key] ?? 0]),
	) as PlayerGameSim["seasonStats"];
};

// playerStats is created with Object.fromEntries and contains all properties, so that this spread is fast and produces an object with fast properties. Otherwise, with a lot of stats (like in ZGMB), it's slow to create and the object is slow to use in GameSim
const buildPlayerStat = () => {
	const stat = { ...playerStats } as PlayerGameSim["stat"];
	for (const key of playerStatsFn.byPos ?? []) {
		Object.assign(stat, { [key]: [] });
	}
	return stat;
};

const getInjuryState = (p: Player, playThroughInjuries: number) => ({
	injury: {
		...p.injury,
		playingThrough:
			p.injury.gamesRemaining > 0 &&
			p.injury.gamesRemaining <= playThroughInjuries,
	},
	injured: p.injury.gamesRemaining > playThroughInjuries,
});

// p.jerseyNumber fallback is for exhibition game players for the current season with no stats
const getJerseyNumber = (p: Player) =>
	p.stats.length > 0 ? p.stats.at(-1)!.jerseyNumber : p.jerseyNumber;

// Key order is part of the serialized game result, so these groups keep the order the player object always had
const getPlayerIdentity = (
	p: Player,
	rating: Player["ratings"][number],
	currentSeason: number,
) => ({
	id: p.pid,
	pid: p.pid, // for getDepthPlayers, eventually do it all this way
	name: `${p.firstName} ${p.lastName}`,
	age: currentSeason - p.born.year,
	pos: rating.pos,
});

// GameSim state, not stats, so it's not part of the box score
const getGameSimState = (p: Player, ctx: PlayerLoadContext) => ({
	energy: 1,
	seasonStats: buildSeasonStats(p.pid, ctx.seasonStatsByPid),
});

const buildGamePlayer = (p: Player, ctx: PlayerLoadContext): LoadedPlayer => {
	const injuryFactor = playThroughInjuriesFactor(p.injury.gamesRemaining);
	const rating = last(p.ratings);

	return {
		...getPlayerIdentity(p, rating, ctx.season),
		valueNoPot: p.valueNoPot * injuryFactor,
		stat: buildPlayerStat(),
		compositeRating: buildCompositeRatings(rating, injuryFactor, ctx),
		skills: rating.skills,
		...getInjuryState(p, ctx.playThroughInjuries),
		jerseyNumber: getJerseyNumber(p),
		// Reset ptModifier for AI teams. This should not be necessary since it should always be 1, but let's be safe.
		ptModifier: ctx.isAiTeam ? 1 : p.ptModifier,
		ovrs: scaleOvrs(rating.ovrs, ctx.coach.effects) as PlayerGameSim["ovrs"],
		...getGameSimState(p, ctx),
	};
};

const buildTeamStat = (): TeamGameSim["stat"] => {
	const stat = { ...teamStats } as TeamGameSim["stat"];
	stat.ptsQtrs = [0];

	if (teamStatsFn.byPos) {
		for (const key of teamStatsFn.byPos) {
			if (!key.startsWith("opp")) {
				Object.assign(stat, { [key]: [] });
			}
		}
	}
	return stat;
};

const buildPlayerLoadContext = async (
	teamInput: TeamInput,
	players: Player[],
	allStarGame: boolean,
	playThroughInjuries: number,
): Promise<PlayerLoadContext> => {
	const compositeWeights = Object.entries(COMPOSITE_WEIGHTS);
	const coach = await getCoachEffects(teamInput, allStarGame);
	const compositeKeys = compositeWeights.map(([key]) => key);
	const compositeFactors = compositeFactorList(coach.effects, compositeKeys);
	return {
		season: g.get("season"),
		playThroughInjuries,
		compositeWeights,
		compositeFactors,
		coach,
		seasonStatsByPid: await loadSeasonStatsByPid(players, allStarGame),
		isAiTeam: !g.get("userTids").includes(teamInput.tid) || g.get("spectator"),
	};
};

const getTeamRecord = (teamSeason: TeamSeasonInput) => ({
	won: teamSeason.won,
	lost: teamSeason.lost,
	tied: hasTies("current") ? teamSeason.tied : undefined,
	otl: g.get("otl", "current") ? teamSeason.otl : undefined,
	cid: teamSeason.cid,
	did: teamSeason.did,
});

const applyCoachToTeam = (t: LoadedTeam, coach: PlayerLoadContext["coach"]) => {
	if (coach.effects.scheme) {
		t.scheme = coach.effects.scheme;
	}
	if (coach.injuryFactor !== 1) {
		t.injuryFactor = coach.injuryFactor;
	}
	if (coach.penaltyFactor !== 1) {
		t.penaltyFactor = coach.penaltyFactor;
	}
	return t;
};

// What GameSim fills in as the game goes on
const emptyGameSimState = () => ({
	synergy: { off: 0, def: 0, reb: 0 },
});

const buildLoadedTeam = (
	teamInput: TeamInput,
	teamSeason: TeamSeasonInput,
	ovr: number,
	players: Player[],
	playerContext: PlayerLoadContext,
): LoadedTeam =>
	applyCoachToTeam(
		{
			id: teamInput.tid,
			pace: 0,
			...getTeamRecord(teamSeason),
			ovr,
			stat: buildTeamStat(),
			player: players.map((p) => buildGamePlayer(p, playerContext)),
			...emptyGameSimState(),
			depth: teamInput.depth,
		},
		playerContext.coach,
	);

const getTeamOvr = async (
	teamInput: TeamInput,
	players: Player[],
	playoffs: boolean,
) => {
	const actualPlayThroughInjuries = getActualPlayThroughInjuries(teamInput);

	if (!isFuzzDisabled()) {
		await loadUserScoutingLevel();
	}

	return {
		ovr: getInjuryAdjustedOvr(players, actualPlayThroughInjuries, playoffs),
		playThroughInjuries: actualPlayThroughInjuries[playoffs ? 1 : 0],
	};
};

const prepareTeamLoad = async (
	teamInput: TeamInput,
	players: Player[],
	allStarGame: boolean,
) => {
	const playoffs = g.get("phase") === PHASE.PLAYOFFS;
	const { ovr, playThroughInjuries } = await getTeamOvr(
		teamInput,
		players,
		playoffs,
	);
	const playerContext = await buildPlayerLoadContext(
		teamInput,
		players,
		allStarGame,
		playThroughInjuries,
	);
	return { ovr, playerContext };
};

export const processTeam = async (
	teamInput: TeamInput,
	teamSeason: TeamSeasonInput,
	players: Player[],
): Promise<LoadedTeam> => {
	initStatTemplates();

	const allStarGame = isAllStarTid(teamInput.tid);

	if (!allStarGame) {
		players.sort((a, b) => a.rosterOrder - b.rosterOrder);
	}

	const { ovr, playerContext } = await prepareTeamLoad(
		teamInput,
		players,
		allStarGame,
	);
	return buildLoadedTeam(teamInput, teamSeason, ovr, players, playerContext);
};

const ALL_STAR_TEAM_SEASON: TeamSeasonInput = {
	cid: -1,
	did: -1,
	won: 0,
	lost: 0,
	tied: 0,
	otl: 0,
};

const loadAllStarPlayers = async (tid: number, allStars: AllStars) => {
	const allStarsTeamInd = tid === ALL_STAR_GAME_TIDS[0] ? 0 : 1;
	const players = [];
	for (const { pid } of allStars.teams[allStarsTeamInd]) {
		const p = await idb.cache.players.get(pid);

		// Can happen if player was deleted before starting sim
		if (p) {
			players.push(p);
		}
	}
	return players;
};

const loadAllStarTeam = async (tid: number, allStars: AllStars) => {
	const players = await loadAllStarPlayers(tid, allStars);

	// The All-Star coaches are not any one team, so the depth chart follows what everybody can see
	const depth = await genDepth(
		players,
		undefined,
		false,
		undefined,
		PUBLIC_TID,
	);

	return processTeam(
		{ tid, playThroughInjuries: [0, 0], depth },
		ALL_STAR_TEAM_SEASON,
		players,
	);
};

const loadLeagueTeam = async (tid: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const t = await idb.cache.teams.get(tid);

	if (!t) {
		throw new Error("Invalid tid");
	}

	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[tid, g.get("season")],
	);
	if (!teamSeason) {
		throw new Error("Team season not found");
	}

	return processTeam(t, teamSeason, players);
};

const loadAllStarTeams = async (tids: number[]) => {
	const teams: Record<number, undefined | LoadedTeam> = {};
	const allStars = await getOrCreate(g.get("season"));
	assertDefined(allStars);
	if (!allStars.finalized) {
		await finalize();
	}

	for (const tid of tids) {
		teams[tid] = await loadAllStarTeam(tid, allStars);
	}
	return teams;
};

const loadLeagueTeams = async (tids: number[]) => {
	const teams: Record<number, undefined | LoadedTeam> = {};
	for (const tid of tids) {
		teams[tid] = await loadLeagueTeam(tid);
	}
	return teams;
};

// Loads the teams with these tids, with everything a game needs to simulate them
const loadTeams = (tids: number[], conditions: Conditions) => {
	if (tids.length === 2 && tids.every(isAllStarTid)) {
		// All-Star Game
		return loadAllStarTeams(tids);
	}
	return loadLeagueTeams(tids);
};

export default loadTeams;
