import { makeSeededRandom, clamp } from "@fne/kernel";
import { realGauss } from "../../../common/random.ts";
import type { DraftType } from "../../../common/types/gameAttributes.ts";
import type { PlayInTournament } from "../../../common/types/playoffs.ts";
import g from "../../util/g.ts";
import {
	genPlayoffSeriesFromTeams,
	InvalidPlayoffSettingsError,
} from "../season/genPlayoffSeries.ts";
import { getPlayoffsByConf } from "../season/getPlayoffsByConf.ts";
import { getFirstRoundTeams } from "./getTeamsByRound.ts";
import { getDivisionRanks } from "../../util/orderTeams.ts";
import {
	getHypotheticalTeam,
	type TeamSeasonRecord,
} from "../team/getHypotheticalTeam.ts";

const DEFAULT_NUM_SIMS = 2000;

// Upper bound on play-in games per simulated season (3 per conference)
const MAX_PLAY_IN_GAMES = 48;

type RandomNumbers = {
	numSims: number;
	numTeams: number;
	normals: Float64Array;
	uniforms: Float64Array;
};

const fillNormals = (length: number, random: () => number) => {
	const normals = new Float64Array(length);
	for (let i = 0; i < normals.length; i++) {
		normals[i] = realGauss(0, 1, random);
	}
	return normals;
};

const fillUniforms = (length: number, random: () => number) => {
	const uniforms = new Float64Array(length);
	for (let i = 0; i < uniforms.length; i++) {
		uniforms[i] = random();
	}
	return uniforms;
};

// The random numbers are always the same, so the same inputs always produce the same output. Otherwise the value of a draft pick would change every time it's evaluated.
let randomNumbersCache: RandomNumbers | undefined;
const getRandomNumbers = (numSims: number, numTeams: number) => {
	if (
		randomNumbersCache?.numSims === numSims &&
		randomNumbersCache.numTeams === numTeams
	) {
		return randomNumbersCache;
	}

	const random = makeSeededRandom(1);
	const normals = fillNormals(numSims * numTeams, random);
	const uniforms = fillUniforms(numSims * MAX_PLAY_IN_GAMES, random);

	randomNumbersCache = { numSims, numTeams, normals, uniforms };
	return randomNumbersCache;
};

// Simulate the play-in tournament, assuming all games are coin flips. Returns the tids of the 2 teams that make the playoffs, and marks the result of the 7/8 game in playIn the same way a real game would
const simPlayIn = (playIn: PlayInTournament, getUniform: () => number) => {
	const game78 = playIn[0];
	const game910 = playIn[1];

	let winner78 = game78.home;
	let loser78 = game78.away;
	if (getUniform() < 0.5) {
		winner78 = game78.away;
		loser78 = game78.home;
	}
	winner78.won = 1;

	const winner910 = getUniform() < 0.5 ? game910.home : game910.away;

	const winnerLast = getUniform() < 0.5 ? loser78 : winner910;

	return [winner78.tid, winnerLast.tid];
};

type SlotProbsTeam = {
	// Results of games already played this season. If this is for a future season, everything should be 0.
	teamSeason: TeamSeasonRecord;

	// Number of games left to play, which is all of them for a future season
	gamesLeft: number;

	// Projected winning percentage in those games, and uncertainty (standard deviation) in it
	winp: number;
	winpStd: number;

	// For challengeNoDraftPicks. These teams still affect who makes the playoffs, but they are not in the draft order
	noDraftPick?: boolean;
};

type ByConf = Awaited<ReturnType<typeof getPlayoffsByConf>>;

const toZeroRecordTeams = (teams: SlotProbsTeam[], usePts: boolean) =>
	teams.map((t) =>
		getHypotheticalTeam({ teamSeason: t.teamSeason, won: 0, lost: 0, usePts }),
	);

// Whether the playoff settings are valid only depends on which teams there are, not on their records. So this only needs to be checked once, and then it will never be a problem in the loop below.
const hasValidPlayoffSettings = async (
	teams: SlotProbsTeam[],
	byConf: ByConf,
	season: number,
	usePts: boolean,
) => {
	try {
		await genPlayoffSeriesFromTeams(toZeroRecordTeams(teams, usePts), {
			byConf,
			season,
			skipTiebreakers: true,
		});
	} catch (error) {
		if (error instanceof InvalidPlayoffSettingsError) {
			return false;
		}
		throw error;
	}
	return true;
};

const buildSimTeam = (t: SlotProbsTeam, normal: number, usePts: boolean) => {
	const winp = clamp(t.winp + t.winpStd * normal, 0, 1);
	const won = t.gamesLeft * winp;

	const simTeam = getHypotheticalTeam({
		teamSeason: t.teamSeason,
		won,
		lost: t.gamesLeft - won,
		usePts,
	});

	// playoffRoundsWon -1 makes all playoff teams be ordered by record, even in sports where the real draft order depends on playoff results
	const seasonAttrs = { ...simTeam.seasonAttrs, playoffRoundsWon: -1 };
	return { ...simTeam, seasonAttrs };
};

const buildSimTeams = (
	teams: SlotProbsTeam[],
	normals: Float64Array,
	sim: number,
	usePts: boolean,
) =>
	teams.map((t, i) =>
		buildSimTeam(t, normals[sim * teams.length + i]!, usePts),
	);

const addPlayInQualifiers = (
	tidPlayoffs: number[],
	playIns: PlayInTournament[],
	uniforms: Float64Array,
	sim: number,
) => {
	let uniformIndex = sim * MAX_PLAY_IN_GAMES;
	const getUniform = () => {
		const uniform = uniforms[uniformIndex]!;
		uniformIndex += 1;
		return uniform;
	};
	for (const playIn of playIns) {
		tidPlayoffs.push(...simPlayIn(playIn, getUniform));
	}
};

type SlotSimContext = {
	teams: SlotProbsTeam[];
	draftType: DraftType;
	season: number;
	usePts: boolean;
	needDivisionRanks: boolean;
	byConf: ByConf;
	validPlayoffSettings: boolean;
	normals: Float64Array;
	uniforms: Float64Array;
};

type SimTeam = ReturnType<typeof buildSimTeams>[number];

// Many things below need this, so only compute it once
const getSimDivisionRanks = (ctx: SlotSimContext, simTeams: SimTeam[]) =>
	ctx.needDivisionRanks
		? getDivisionRanks(simTeams, simTeams, {
				season: ctx.season,
				skipTiebreakers: true,
			})
		: undefined;

const getSimTidPlayoffs = async (
	ctx: SlotSimContext,
	simTeams: SimTeam[],
	divisionRanks: Awaited<ReturnType<typeof getDivisionRanks>> | undefined,
	sim: number,
) => {
	if (!ctx.validPlayoffSettings) {
		return [];
	}
	const { playIns, tidPlayoffs } = await genPlayoffSeriesFromTeams(simTeams, {
		byConf: ctx.byConf,
		divisionRanks,
		season: ctx.season,
		skipTiebreakers: true,
	});
	if (playIns) {
		addPlayInQualifiers(tidPlayoffs, playIns, ctx.uniforms, sim);
	}
	return tidPlayoffs;
};

const simFirstRoundOrder = async (ctx: SlotSimContext, sim: number) => {
	const { teams, season } = ctx;
	const simTeams = buildSimTeams(teams, ctx.normals, sim, ctx.usePts);
	const simTeamsWithPicks = simTeams.filter((t, i) => !teams[i]!.noDraftPick);

	const divisionRanks = await getSimDivisionRanks(ctx, simTeams);
	const tidPlayoffs = await getSimTidPlayoffs(
		ctx,
		simTeams,
		divisionRanks,
		sim,
	);

	const { firstRound } = await getFirstRoundTeams({
		allTeams: simTeams,
		teams: simTeamsWithPicks,
		draftType: ctx.draftType,
		tidPlayoffs,
		orderTeamsSettings: { divisionRanks, season, skipTiebreakers: true },
	});

	return firstRound;
};

const createSlotCounts = (teams: SlotProbsTeam[]) => {
	const numSlots = teams.filter((t) => !t.noDraftPick).length;

	const counts: number[][] = [];
	for (let i = 0; i < teams.length; i++) {
		counts.push(new Array(numSlots).fill(0));
	}
	return counts;
};

const tallySlotCounts = async (
	ctx: SlotSimContext,
	counts: number[][],
	numSims: number,
) => {
	const indexesByTid = new Map<number, number>();
	for (const [i, t] of ctx.teams.entries()) {
		indexesByTid.set(t.teamSeason.tid, i);
	}

	for (let sim = 0; sim < numSims; sim++) {
		const firstRound = await simFirstRoundOrder(ctx, sim);

		for (const [slot, t] of firstRound.entries()) {
			counts[indexesByTid.get(t.tid)!]![slot]! += 1;
		}
	}
};

const slotCountsToProbs = (
	teams: SlotProbsTeam[],
	counts: number[][],
	numSims: number,
) => {
	const probs = new Map<number, number[]>();
	for (const [i, t] of teams.entries()) {
		if (!t.noDraftPick) {
			probs.set(
				t.teamSeason.tid,
				counts[i]!.map((count) => count / numSims),
			);
		}
	}
	return probs;
};

type SlotProbsParams = {
	teams: SlotProbsTeam[];
	draftType: DraftType;
	numSims?: number;

	// The season `teams` are for, which determines which settings are used. For a future season, the playoffs are based on the settings for that season, not whatever was used in the past.
	season: number;
};

const createSlotSimContext = async (
	{ teams, draftType, season }: SlotProbsParams,
	numSims: number,
): Promise<SlotSimContext> => {
	const usePts = g.get("pointsFormula", season) !== "";

	// Division ranks only matter if division leaders get a seeding boost in the playoffs
	const needDivisionRanks = g.get("playoffsNumTeamsDiv", season) > 0;
	const byConf = await getPlayoffsByConf(season);
	const { normals, uniforms } = getRandomNumbers(numSims, teams.length);
	const validPlayoffSettings = await hasValidPlayoffSettings(
		teams,
		byConf,
		season,
		usePts,
	);

	return {
		teams,
		draftType,
		season,
		usePts,
		needDivisionRanks,
		byConf,
		validPlayoffSettings,
		normals,
		uniforms,
	};
};

/**
 * Before the regular season is over, we don't know the order of teams going into the draft lottery. This estimates it by simulating the rest of the season many times, using the real rules for playoff qualification and draft order.
 *
 * Returns the probability of each team being in each slot of the first round order before the lottery (so index 0 is the team with the best lottery odds). Teams with no draft pick are not included.
 *
 * If the playoff settings are not valid for these teams, this assumes there are no playoffs, so the order is just based on record. That can happen because `teams` are not always the teams that those settings were made for. Like in the offseason, the playoff settings for `season` are still in effect, but teams could have already been added or removed for the next season. Or in God Mode, teams can be removed before the playoff settings are fixed.
 */
export const getFirstRoundSlotProbs = async (params: SlotProbsParams) => {
	const { teams, numSims = DEFAULT_NUM_SIMS } = params;
	const ctx = await createSlotSimContext(params, numSims);

	const counts = createSlotCounts(teams);
	await tallySlotCounts(ctx, counts, numSims);

	return slotCountsToProbs(teams, counts, numSims);
};
