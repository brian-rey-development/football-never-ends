import fastDeepEqual from "fast-deep-equal";
import {
	chunk,
	groupByUnique,
	omit,
	orderBy,
	range,
	assertDefined,
} from "../../../common/utils.ts";
import { pruneEmptyWinners, showStatsByType } from "../../../common/awards.ts";
import type {
	Award,
	AwardInfoIndividual,
	AwardInfoTeam,
	AwardPlayer,
} from "../../../common/types/awards.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { type StatOverridesByMatchup, getPlayers } from "./getPlayers.ts";
import g from "../../util/g.ts";
import { idb } from "../../db/idb.ts";
import { TEAM_AWARD_INFO } from "../../../common/constants.ts";
import { hashPlayoffSeries } from "./hashPlayoffSeries.ts";

import {
	type Players,
	type TeamInfos,
	type AwardDef,
	type ExpandedAward,
	type AwardStatRange,
	type Evaluate,
	filterPlayersForAward,
	FormulaEvaluators,
} from "./awardFilters.ts";
import { scorePlayers } from "./awardScoring.ts";

// Dropping players who score -Infinity only provably keeps the winners of team awards picked by position, which skip -Infinity players. Other awards can differ: individual awards return one empty winner per -Infinity pick, team awards not picked by position take the top players before dropping the ones without stats, and rookie awards look at every player to find the first season with stats.
const assertWinnersOnlyIsSafe = ({
	awards,
	winnersOnly,
}: ProcessAwardsParams) => {
	if (!winnersOnly) {
		return;
	}
	for (const award of awards) {
		const isTeamAward = award.numTeams !== undefined;
		if (!isTeamAward || !TEAM_AWARD_INFO.byPos || award.rookie) {
			throw new Error(`winnersOnly is not supported for award ${award.name}`);
		}
	}
};

type PlayoffSeriesMatchup = NonNullable<
	Awaited<ReturnType<typeof idb.merged.playoffSeries.get>>
>["series"][number][number];

const seriesToAward =
	(baseAward: AwardDef) =>
	(series: PlayoffSeriesMatchup): ExpandedAward | undefined => {
		if (!series.away) {
			return;
		}

		return {
			...baseAward,
			group: {
				type: "playoffSeries",
				tids: [series.home.tid, series.away.tid],
			},
		};
	};

const PLACEHOLDER_SERIES_TIDS: [number, number] = [-1, -1];

const placeholderSeriesAward = (baseAward: AwardDef): ExpandedAward => ({
	...baseAward,
	group: { type: "playoffSeries", tids: PLACEHOLDER_SERIES_TIDS },
});

const expandPlayoffSeriesAward = async (
	baseAward: AwardDef,
	statRange: number,
	season: number,
): Promise<ExpandedAward[]> => {
	const playoffSeries = await idb.merged.playoffSeries.get(season);
	const roundSeries = playoffSeries?.series.at(statRange) ?? [];
	const expandedAwards = roundSeries
		.map(seriesToAward(baseAward))
		.filter((award) => award !== undefined);

	// Show placeholder award if no series
	if (expandedAwards.length === 0) {
		return [placeholderSeriesAward(baseAward)];
	}
	return expandedAwards;
};

const expandByConf = (baseAward: AwardDef, season: number): ExpandedAward[] =>
	g.get("confs", season).map((conf) => ({
		...baseAward,
		group: { type: "conf", cid: conf.cid },
	}));

const expandByDiv = (baseAward: AwardDef, season: number): ExpandedAward[] =>
	g.get("divs", season).map((div) => ({
		...baseAward,
		group: { type: "div", did: div.did },
	}));

// Handle conf/div/series awards - make copies for each one
const expandAward = (
	baseAward: AwardDef,
	season: number,
): ExpandedAward[] | Promise<ExpandedAward[]> => {
	// Check playoff series first, since conf/div grouping is ignored for playoff series awards
	if (typeof baseAward.statRange === "number") {
		return expandPlayoffSeriesAward(baseAward, baseAward.statRange, season);
	}
	if (baseAward.group === "conf") {
		return expandByConf(baseAward, season);
	}
	if (baseAward.group === "div") {
		return expandByDiv(baseAward, season);
	}
	return [omit(baseAward, ["group"])];
};

type RealizeContext = {
	players: Players;
	teamInfos: TeamInfos;
	numPlayersPerIndividualAward: number;
	statOverridesByMatchup: StatOverridesByMatchup | undefined;
};

type AwardGroup = ExpandedAward["group"];
type SeriesGroup = Extract<AwardGroup, { type: "playoffSeries" }>;

const filterByTeamGrouping = (
	players: Players,
	statRange: AwardStatRange,
	teamInfos: TeamInfos,
	grouping: { key: "did" | "cid"; id: number },
) =>
	players.filter((p) => {
		const currentStats = p.currentStats[statRange];
		if (!currentStats) {
			return false;
		}
		const tid = currentStats.tid;
		return teamInfos[tid]?.[grouping.key] === grouping.id;
	});

const filterBySeries = (
	players: Players,
	group: SeriesGroup,
	statRange: AwardStatRange,
	statOverridesByMatchup: StatOverridesByMatchup | undefined,
) =>
	players.filter((p) => {
		if (statOverridesByMatchup) {
			const matchupKey = hashPlayoffSeries(group);
			const statOverrides = statOverridesByMatchup[matchupKey]?.[p.pid];
			if (statOverrides) {
				return group.tids.includes(statOverrides.tid);
			}
		}

		// This is a playoff series, so look for playoff series tid, in case player was somehow traded/moved to the playoff team and didn't record a regular season stat with them
		const currentStats = p.currentStats[statRange];
		return currentStats && group.tids.includes(currentStats.tid);
	});

const filterPlayersByGroup = (
	players: Players,
	group: AwardGroup,
	statRange: AwardStatRange,
	{ teamInfos, statOverridesByMatchup }: RealizeContext,
) => {
	if (!group) {
		return players;
	}
	if (group.type === "div") {
		const grouping = { key: "did", id: group.did } as const;
		return filterByTeamGrouping(players, statRange, teamInfos, grouping);
	}
	if (group.type === "conf") {
		const grouping = { key: "cid", id: group.cid } as const;
		return filterByTeamGrouping(players, statRange, teamInfos, grouping);
	}
	return filterBySeries(players, group, statRange, statOverridesByMatchup);
};

const getAwardScore = (
	p: Players[number],
	award: ExpandedAward,
	{ statOverridesByMatchup }: RealizeContext,
) => {
	// Use statOverridesByMatchup score if it exists, for old Award Races
	if (statOverridesByMatchup && award.group?.type === "playoffSeries") {
		const matchupKey = hashPlayoffSeries(award.group);
		const statOverrides = statOverridesByMatchup[matchupKey]?.[p.pid];
		if (statOverrides) {
			return statOverrides.score;
		}
	}

	const score = p.scores[award.shortName] ?? -Infinity;
	if (Number.isNaN(score)) {
		return -Infinity;
	}
	return score;
};

const getStatOverrides = (
	currentStats: NonNullable<Players[number]["currentStats"][AwardStatRange]>,
	award: ExpandedAward,
	score: number,
) => {
	const stats = showStatsByType[award.showStats];
	if (!stats) {
		throw new Error("Invalid showStats");
	}

	const statOverrides: AwardPlayer["statOverrides"] = {
		score,
	};
	for (const stat of stats) {
		if (currentStats[stat] !== undefined) {
			statOverrides[stat] = currentStats[stat];
		}
	}
	return statOverrides;
};

const currentSeriesStats = (
	currentStats: NonNullable<Players[number]["currentStats"][AwardStatRange]>,
	award: ExpandedAward,
	score: number,
) => ({
	tid: currentStats.tid,
	statOverrides: getStatOverrides(currentStats, award, score),
});

// Find statOverrides values from original awards, if possible. Otherwise we won't have any stats to display on Award Races for playoff series awards if box scores are deleted
const findSavedSeriesOverrides = (
	group: SeriesGroup,
	pid: number,
	statOverridesByMatchup: StatOverridesByMatchup,
) => {
	const matchupKey = hashPlayoffSeries(group);
	const statOverridesAndTid = statOverridesByMatchup[matchupKey]?.[pid];
	if (!statOverridesAndTid) {
		return;
	}
	return {
		tid: statOverridesAndTid.tid,
		statOverrides: omit(statOverridesAndTid, [
			"tid",
		]) as AwardPlayer["statOverrides"],
	};
};

type IndividualWinnerParams = {
	p: Players[number];
	award: ExpandedAward;
	statRange: AwardStatRange;
	context: RealizeContext;
};

// Save playoff series stats if possible
const getPlayoffSeriesWinner = (
	{ p, award, statRange, context }: IndividualWinnerParams,
	group: SeriesGroup,
	score: number,
) => {
	const { statOverridesByMatchup } = context;
	const currentStats = p.currentStats[statRange];
	const found = currentStats
		? currentSeriesStats(currentStats, award, score)
		: statOverridesByMatchup &&
			findSavedSeriesOverrides(group, p.pid, statOverridesByMatchup);

	if (!found) {
		// No stats, no statOverrides, nothing to do here!
		return {};
	}
	return { pid: p.pid, tid: found.tid, statOverrides: found.statOverrides };
};

const getIndividualWinner = (params: IndividualWinnerParams) => {
	const { p, award, statRange, context } = params;
	const score = getAwardScore(p, award, context);
	if (score === -Infinity) {
		return {};
	}

	const { group } = award;
	const canUseSeries =
		p.currentStats[statRange] || context.statOverridesByMatchup;
	if (group?.type === "playoffSeries" && canUseSeries) {
		return getPlayoffSeriesWinner(params, group, score);
	}

	return toWinnerRef(p, statRange);
};

const countPositionsNeeded = (positions: string[], numTeams: number) => {
	// A position could be listed multiple times per team
	const positionsNeeded = new Map<string, number>();
	for (const pos of positions) {
		const count = positionsNeeded.get(pos) ?? 0;
		positionsNeeded.set(pos, count + numTeams);
	}
	return positionsNeeded;
};

const takeForPosition = (
	playersByPos: Record<string, Players>,
	positionsNeeded: Map<string, number>,
	p: Players[number],
) => {
	const pos = p.pos;
	const needed = positionsNeeded.get(pos);
	if (needed === undefined || needed <= 0) {
		return;
	}

	playersByPos[pos] ??= [];
	playersByPos[pos].push(p);

	if (needed === 1) {
		positionsNeeded.delete(pos);
	} else {
		positionsNeeded.set(pos, needed - 1);
	}
};

// Take the best players at each position until every slot on every team has one
const pickPlayersByPos = (
	sortedPlayers: Players,
	positions: string[],
	numTeams: number,
	isEligible: (p: Players[number]) => boolean,
) => {
	const playersByPos: Record<string, Players> = {};
	const positionsNeeded = countPositionsNeeded(positions, numTeams);

	for (const p of sortedPlayers) {
		if (isEligible(p)) {
			takeForPosition(playersByPos, positionsNeeded, p);
		}
		if (positionsNeeded.size === 0) {
			break;
		}
	}

	return playersByPos;
};

type TeamAwardPositions = Extract<
	typeof TEAM_AWARD_INFO,
	{ byPos: true }
>["positions"];

type TeamWinnersInput = {
	sortedPlayers: Players;
	award: ExpandedAward;
	numTeams: number;
	statRange: AwardStatRange;
	context: RealizeContext;
};

const toWinnerRef = (p: Players[number], statRange: AwardStatRange) => {
	const tid = p.currentStats[statRange]?.tid;
	assertDefined(tid);
	return { pid: p.pid, tid };
};

const getSlotWinner = (
	p: Players[number] | undefined,
	pos: string,
	statRange: AwardStatRange,
) => {
	if (p === undefined) {
		// We still want to know what position this slot is for
		return { pos };
	}
	const tid = p.currentStats[statRange]?.tid;
	assertDefined(tid);
	return { pid: p.pid, pos, tid };
};

const getTeamWinnersByPos = (
	input: TeamWinnersInput,
	positionsByShowStats: TeamAwardPositions,
) => {
	const { sortedPlayers, award, numTeams, statRange, context } = input;
	const positions =
		positionsByShowStats[award.showStats] ?? positionsByShowStats.default;
	const playersByPos = pickPlayersByPos(
		sortedPlayers,
		positions,
		numTeams,
		(p) => getAwardScore(p, award, context) !== -Infinity,
	);

	return range(numTeams).map(() =>
		positions.map((pos) =>
			getSlotWinner(playersByPos[pos]?.shift(), pos, statRange),
		),
	);
};

const getTeamWinnersByCount = (
	{ sortedPlayers, numTeams, statRange }: TeamWinnersInput,
	numPlayersPerTeam: number,
) => {
	const numPlayers = numTeams * numPlayersPerTeam;
	const winnerPlayers: AwardInfoTeam["winner"][number] = sortedPlayers
		.slice(0, numPlayers)
		.filter((p) => p.currentStats[statRange])
		.map((p) => toWinnerRef(p, statRange));

	const winner = chunk(winnerPlayers, numPlayersPerTeam);

	// Placeholder teams if there are no or very few players
	while (winner.length < numTeams) {
		winner.push([]);
	}

	return winner;
};

const getTeamWinners = (input: TeamWinnersInput) => {
	if (TEAM_AWARD_INFO.byPos) {
		return getTeamWinnersByPos(input, TEAM_AWARD_INFO.positions);
	}
	return getTeamWinnersByCount(input, TEAM_AWARD_INFO.numPlayersPerTeam);
};

const sortAwardCandidates = (
	award: ExpandedAward,
	players: Players,
	context: RealizeContext,
) => {
	const statRange = award.statRange ?? "regularSeason";
	const filteredPlayers = filterPlayersByGroup(
		players,
		award.group,
		statRange,
		context,
	);
	return orderBy(
		filteredPlayers,
		(p) => getAwardScore(p, award, context),
		"desc",
	);
};

const realizeIndividualAward = (
	award: ExpandedAward,
	sortedPlayers: Players,
	context: RealizeContext,
): Award => {
	const statRange = award.statRange ?? "regularSeason";
	const winner = sortedPlayers
		.slice(0, context.numPlayersPerIndividualAward)
		.map((p) => getIndividualWinner({ p, award, statRange, context }));
	const { group } = award;
	return omit({ ...award, group, winner }, ["numTeams"]);
};

const realizeTeamAward = (
	award: ExpandedAward,
	numTeams: number,
	sortedPlayers: Players,
	context: RealizeContext,
): Award => {
	const statRange = award.statRange ?? "regularSeason";
	const input: TeamWinnersInput = {
		sortedPlayers,
		award,
		numTeams,
		statRange,
		context,
	};
	const { group } = award;
	return { ...award, numTeams, group, winner: getTeamWinners(input) };
};

const realizeExpandedAward = (
	award: ExpandedAward,
	baseFilteredPlayers: Players,
	context: RealizeContext,
): Award => {
	const sortedPlayers = sortAwardCandidates(
		award,
		baseFilteredPlayers,
		context,
	);

	const numTeams = award.numTeams;
	if (numTeams === undefined) {
		return realizeIndividualAward(award, sortedPlayers, context);
	}

	return realizeTeamAward(award, numTeams, sortedPlayers, context);
};

const hasOpoyAward = (expandedAwards: ExpandedAward[]) =>
	expandedAwards.some(
		(award) => award.numTeams === undefined && award.opoyFormula !== undefined,
	);

const realizeAward = async (
	baseAward: AwardDef,
	season: number,
	context: RealizeContext,
) => {
	const { players, teamInfos } = context;
	const base = filterPlayersForAward(players, baseAward, season, teamInfos);
	const expandedAwards = await expandAward(baseAward, season);

	return {
		awards: expandedAwards.map((award) =>
			realizeExpandedAward(award, base, context),
		),
		hasOpoy: hasOpoyAward(expandedAwards),
	};
};

const OPOY_BUMP_RATIO = 1.2;

type OpoyBumpParams = {
	opoyAward: AwardInfoIndividual;
	mvpAward: AwardInfoIndividual;
	mvp: Players[number];
	opoy: Players[number];
	formulaEvaluators: FormulaEvaluators;
	context: RealizeContext;
};

const scoreByOpoyFormula = (
	p: Players[number],
	award: AwardInfoIndividual,
	evaluate: Evaluate,
) => {
	const currentStats = p.currentStats[award.statRange ?? "regularSeason"];
	return currentStats ? evaluate(currentStats) : undefined;
};

const mvpClearlyBeatsOpoy = (params: OpoyBumpParams) => {
	const { opoyAward, mvpAward, mvp, opoy } = params;
	const evaluate = params.formulaEvaluators.getFormulaEvaluator(
		opoyAward.opoyFormula!,
		opoyAward,
	);
	const mvpScore = scoreByOpoyFormula(mvp, mvpAward, evaluate);
	const opoyScore = scoreByOpoyFormula(opoy, opoyAward, evaluate);

	return (
		mvpScore !== undefined &&
		opoyScore !== undefined &&
		mvpScore / opoyScore > OPOY_BUMP_RATIO
	);
};

// MVP is a QB - if that QB is a significantly better offensive player (by opoyFormula) than the initial OPOY, then bump them to the top of the list
const bumpQbMvpInOpoy = (params: OpoyBumpParams) => {
	if (!mvpClearlyBeatsOpoy(params)) {
		return;
	}

	const { opoyAward, mvpAward } = params;
	const mvpWinner = mvpAward.winner[0]!;
	opoyAward.winner = [
		{ ...mvpWinner, opoyOverride: true as const },
		// If MVP QB was already in OPOY rankings, bump him up to #1 rather than having him on there twice
		...opoyAward.winner.filter((p) => p.pid !== mvpWinner.pid),
	].slice(0, params.context.numPlayersPerIndividualAward);
};

// Need to see if there is an MVP award (not multiple ones, then it's ambiguous what formula to use) that lines up with this award
const findMatchingMvpAward = (
	opoyAward: Award,
	flatRealizedAwards: Award[],
) => {
	const mvpAwards = flatRealizedAwards.filter(
		(award) =>
			award.numTeams === undefined &&
			award.actAs === "mvp" &&
			fastDeepEqual(opoyAward.group, award.group),
	);
	if (mvpAwards.length === 1) {
		return mvpAwards[0]! as AwardInfoIndividual;
	}
};

type OpoyOverridesParams = {
	realizedAwards: Award[][];
	formulaEvaluators: FormulaEvaluators;
	context: RealizeContext;
};

const isIndividualOpoyAward = (award: Award): award is AwardInfoIndividual =>
	award.numTeams === undefined && award.opoyFormula !== undefined;

const bumpWhenMvpIsQb = (
	opoyAward: AwardInfoIndividual,
	mvpAward: AwardInfoIndividual,
	params: OpoyOverridesParams,
) => {
	const mvpPid = mvpAward.winner[0]?.pid;
	const opoyPid = opoyAward.winner[0]?.pid;
	if (mvpPid === undefined || opoyPid === undefined) {
		return;
	}

	const playersByPid = groupByUnique(params.context.players, "pid");
	const mvp = playersByPid[mvpPid];
	const opoy = playersByPid[opoyPid];
	if (mvp?.pos === "QB" && opoy) {
		bumpQbMvpInOpoy({ ...params, opoyAward, mvpAward, mvp, opoy });
	}
};

const applyOpoyOverrides = (params: OpoyOverridesParams) => {
	const flatRealizedAwards = params.realizedAwards.flat();
	for (const opoyAward of flatRealizedAwards.filter(isIndividualOpoyAward)) {
		const mvpAward = findMatchingMvpAward(opoyAward, flatRealizedAwards);
		if (mvpAward) {
			bumpWhenMvpIsQb(opoyAward, mvpAward, params);
		}
	}
};

const realizeAllAwards = async (
	awards: GameAttributesLeague["awards"],
	season: number,
	context: RealizeContext,
	formulaEvaluators: FormulaEvaluators,
) => {
	const realized = await Promise.all(
		awards.map((baseAward) => realizeAward(baseAward, season, context)),
	);
	const realizedAwards = realized.map((row) => pruneEmptyWinners(row.awards));

	if (realized.some((row) => row.hasOpoy)) {
		applyOpoyOverrides({ realizedAwards, formulaEvaluators, context });
	}

	return realizedAwards;
};

type ProcessAwardsParams = {
	awards: GameAttributesLeague["awards"];
	extraStatRanges: (
		| NonNullable<GameAttributesLeague["awards"][number]["statRange"]>
		| "regularSeason"
	)[];
	extraStats: string[];
	numPlayersPerIndividualAward: number;
	season: number;
	statOverridesByMatchup: StatOverridesByMatchup | undefined;

	// For callers that only need to know who won. Much faster, since it skips players who can't win and the ratings that are only displayed, so no players are returned.
	winnersOnly?: boolean;
};

const collectStatRanges = ({ awards, extraStatRanges }: ProcessAwardsParams) =>
	new Set([
		...awards.map((award) => award.statRange ?? "regularSeason"),
		...extraStatRanges,
	]);

const loadScoredPlayers = async (
	params: ProcessAwardsParams,
	formulaEvaluators: FormulaEvaluators,
) => {
	const { awards, season, statOverridesByMatchup } = params;
	const { players, teamInfos } = await getPlayers(
		season,
		collectStatRanges(params),
		statOverridesByMatchup,
		formulaEvaluators.variables,
		{ winnersOnly: params.winnersOnly ?? false },
	);

	scorePlayers({ players, awards, formulaEvaluators, season, teamInfos });
	return { players, teamInfos };
};

const realizeScoredPlayers = (
	params: ProcessAwardsParams,
	scored: Awaited<ReturnType<typeof loadScoredPlayers>>,
	formulaEvaluators: FormulaEvaluators,
) => {
	const context: RealizeContext = {
		...scored,
		numPlayersPerIndividualAward: params.numPlayersPerIndividualAward,
		statOverridesByMatchup: params.statOverridesByMatchup,
	};
	return realizeAllAwards(
		params.awards,
		params.season,
		context,
		formulaEvaluators,
	);
};

export const processAwards = async (params: ProcessAwardsParams) => {
	assertWinnersOnlyIsSafe(params);

	const formulaEvaluators = new FormulaEvaluators(
		params.awards,
		params.extraStats,
	);
	const scored = await loadScoredPlayers(params, formulaEvaluators);
	const realizedAwards = await realizeScoredPlayers(
		params,
		scored,
		formulaEvaluators,
	);

	return {
		errorMessages: formulaEvaluators.errorMessages,
		players: params.winnersOnly ? [] : scored.players,
		realizedAwards,
	};
};
