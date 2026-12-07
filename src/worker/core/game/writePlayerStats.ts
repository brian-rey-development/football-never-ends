import { clamp, last, randIntWith, type Rng } from "@fne/kernel";
import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import * as sim from "../../util/sim.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Player } from "../../../common/types/player.ts";
import type { GamePlayer, GameResults, GameResultTeam } from "./types.ts";
import stats from "../player/stats.ts";
import { statsRowIsCurrent } from "../player/statsRowIsCurrent.ts";
import { assertDefined } from "../../../common/utils.ts";
import getWinner from "../../../common/getWinner.ts";
import {
	isAllStarGame,
	getRatingLossChance,
	INJURY_RATING_LOSS_MAX,
	INJURY_RATINGS,
} from "@fne/football";
import getLevelLastThree from "../finances/getLevelLastThree.ts";
import addRatingsRow from "../player/addRatingsRow.ts";
import addStatsRow from "../player/addStatsRow.ts";
import checkStatisticalFeat from "../player/checkStatisticalFeat.ts";
import develop from "../player/develop.ts";
import { postGameRng } from "./gameRng.ts";
import injury from "../player/injury.ts";
import limitRating from "../player/limitRating.ts";
import updateValues from "../player/updateValues.ts";
import { loadUserValueInputs } from "../player/userValue.ts";
import { getUserValue } from "../player/userValue.ts";
const MAX_STATS = stats.max.map(
	(key) => [key, key.replace("Max", "")] as const,
);

const gameOrWeek = "week";

const REAGGRAVATE_CHANCE = 0.33;

type InjuredGamePlayer = {
	pos: string;
	injury: {
		type: string;
		gamesRemaining: number;
		playingThrough?: boolean;
		newThisGame?: boolean;
	};
	injuryAtStart?: { type: string; gamesRemaining: number };
};

const shouldReaggravate = (p: InjuredGamePlayer, p2: Player, rng: Rng) =>
	p.injury.gamesRemaining > 0 &&
	(p2.injury.gamesRemaining < p.injury.gamesRemaining ||
		rng() < REAGGRAVATE_CHANCE);

// Rolls the new injury, which may instead reaggravate the one the player played through. Returns the extra days of a reaggravation.
const rollInjury = async (p: InjuredGamePlayer, p2: Player, rng: Rng) => {
	const healthLevel = await getLevelLastThree("health", {
		tid: p2.tid,
	});

	p2.injury = injury(healthLevel, rng);

	// Is this a reinjury or not?
	if (!shouldReaggravate(p, p2, rng)) {
		return undefined;
	}

	// Reaggravate previous injury
	const reaggravateExtraDays = randIntWith(rng, 1, 10);
	p2.injury.gamesRemaining = p.injury.gamesRemaining + reaggravateExtraDays;
	p2.injury.type = p.injury.type;
	return reaggravateExtraDays;
};

const recordInjuryInBoxScore = (p: InjuredGamePlayer, p2: Player) => {
	// So it gets written to box score... save the old injury (if playing through injury
	if (p.injury.playingThrough) {
		p.injuryAtStart = {
			type: p.injury.type,
			gamesRemaining: p.injury.gamesRemaining,
		};
	}
	p.injury = {
		type: p2.injury.type,
		gamesRemaining: p2.injury.gamesRemaining,
		newThisGame: true,
	};
};

const recordInjuryOnPlayer = (p2: Player) => {
	if (!p2.injuries) {
		// Not sure why this is needed, but some users had problems
		p2.injuries = [];
	}
	p2.injuries.push({
		season: g.get("season"),
		games: p2.injury.gamesRemaining,
		type: p2.injury.type,
	});
};

const buildInjuryText = (p: InjuredGamePlayer, p2: Player) => {
	const gamesLeft = p2.injury.gamesRemaining - 1;
	const unit = gamesLeft === 1 ? gameOrWeek : `${gameOrWeek}s`;

	return `${p.pos} <a href="${helpers.leagueUrl([
		"player",
		p2.pid,
	])}">${p2.firstName} ${p2.lastName}</a> - ${p2.injury.type}, ${gamesLeft} ${unit}`;
};

// Adds the injury to the user's list and says whether the sim should stop
const notifyUserOfInjury = (
	p: InjuredGamePlayer,
	p2: Player,
	injuryTexts: string[],
) => {
	if (g.get("userTid") !== p2.tid) {
		return false;
	}

	if (p2.injury.gamesRemaining > 1) {
		injuryTexts.push(buildInjuryText(p, p2));
	}

	return (
		g.get("stopOnInjury") &&
		p2.injury.gamesRemaining > g.get("stopOnInjuryGames") &&
		!local.autoPlayUntil
	);
};

const getInjuryLength = (gamesRemaining: number) => {
	if (gamesRemaining >= 8) {
		return "long";
	}
	if (gamesRemaining >= 4) {
		return "medium";
	}
	return "short";
};

const getRegularSeasonInjuryScore = (
	playerQuality: number,
	injuryLength: string,
) => {
	if (playerQuality > 10 && injuryLength === "long") {
		// Good player, long injury
		return 20;
	}
	if (playerQuality > 10 || injuryLength !== "short") {
		// Good player or medium/long injury
		return 10;
	}
	// Mediocre player, short injury
	return 0;
};

// How much the news feed cares about this injury, from the player's quality and how long he is out
const getInjuryScore = (
	playerQuality: number,
	playoffs: boolean,
	injuryLength: string,
) => {
	if (playerQuality <= 0) {
		// Bad player, playoffs, medium/long injury
		// Bad player, regular season or short injury
		return playoffs && injuryLength !== "short" ? 10 : 0;
	}

	if (playoffs) {
		// Good player or medium/long injury in playoffs
		// Mediocre player, short injury in playoffs
		return playerQuality > 10 || injuryLength !== "short" ? 20 : 10;
	}

	return getRegularSeasonInjuryScore(playerQuality, injuryLength);
};

const computeInjuryScore = async (p2: Player) => {
	const playoffs = g.get("phase") === PHASE.PLAYOFFS;
	const injuryLength = getInjuryLength(p2.injury.gamesRemaining);

	// 0 to 25, where 0 is role player and 25 is star
	await loadUserValueInputs();
	let playerQuality = clamp(getUserValue(p2, true) - 50, 0, 25);
	playerQuality -= 7;

	const score = getInjuryScore(playerQuality, playoffs, injuryLength);

	if (p2.injury.gamesRemaining === 1) {
		// Never really care about single game injuries much
		return 0;
	}
	return score;
};

const buildInjuryEventText = (
	p: InjuredGamePlayer,
	p2: Player,
	reaggravateExtraDays: number | undefined,
) => {
	const verb =
		reaggravateExtraDays === undefined
			? "was injured"
			: `reaggravated ${helpers.pronoun(g.get("gender"), "his")} injury`;
	const unit = p2.injury.gamesRemaining === 1 ? gameOrWeek : `${gameOrWeek}s`;

	return `${p.pos} <a href="${helpers.leagueUrl(["player", p2.pid])}">${
		p2.firstName
	} ${p2.lastName}</a> ${verb}! (${p2.injury.type}, out for ${
		p2.injury.gamesRemaining
	} ${unit})`;
};

const logInjuryEvent = (
	p: InjuredGamePlayer,
	p2: Player,
	reaggravateExtraDays: number | undefined,
	score: number,
	conditions: Conditions,
) => {
	logEvent(
		{
			type: "injured",
			text: buildInjuryEventText(p, p2, reaggravateExtraDays),
			showNotification: false,
			pids: [p2.pid],
			tids: [p2.tid],
			score,
		},
		conditions,
	);
};

// Bound pot - can't go up after injury!
const capPotAtPrevious = (
	newRatings: Player["ratings"][number],
	prevRatings: Player["ratings"][number],
) => {
	if (newRatings.pot > prevRatings.pot) {
		newRatings.pot = prevRatings.pot;
	}
	if (newRatings.pots && prevRatings.pots) {
		for (const [pos, pot] of Object.entries(newRatings.pots)) {
			const prevPot = prevRatings.pots[pos];
			if (prevPot !== undefined && pot > prevPot) {
				newRatings.pots[pos] = prevPot;
			}
		}
	}
};

const loseInjuryRatings = (newRatings: Player["ratings"][number], rng: Rng) => {
	for (const rating of INJURY_RATINGS) {
		const current: number = Reflect.get(newRatings, rating);
		Reflect.set(
			newRatings,
			rating,
			limitRating(current - randIntWith(rng, 1, INJURY_RATING_LOSS_MAX)),
		);
	}
};

const applyRatingsLoss = (p2: Player, rng: Rng) => {
	addRatingsRow(p2, p2.injuries.length - 1);
	const newRatings = last(p2.ratings);

	loseInjuryRatings(newRatings, rng);

	// Update ovr and pot
	develop(p2, 0);

	const prevRatings = p2.ratings.at(-2)!;

	capPotAtPrevious(newRatings, prevRatings);

	p2.injuries.at(-1)!.ovrDrop = prevRatings.ovr - newRatings.ovr;
	p2.injuries.at(-1)!.potDrop = prevRatings.pot - newRatings.pot;
};

// Some chance of a loss of athleticism from serious injuries
// 100 game injury: 67% chance of losing between 0 and 10 of spd, jmp, endu
// 50 game injury: 33% chance of losing between 0 and 5 of spd, jmp, endu
const maybeLoseRatings = (p2: Player, rng: Rng) => {
	const ratingsLossChance = getRatingLossChance(p2.injury.gamesRemaining);

	if (
		ratingsLossChance > 0 &&
		rng() < ratingsLossChance &&
		!last(p2.ratings).locked
	) {
		applyRatingsLoss(p2, rng);
		return true;
	}
	return false;
};

const recordInjury = (
	p: InjuredGamePlayer,
	p2: Player,
	pidsInjuredOneGameOrLess: Set<number>,
) => {
	recordInjuryInBoxScore(p, p2);

	if (p2.injury.gamesRemaining <= 1) {
		pidsInjuredOneGameOrLess.add(p2.pid);
	}

	recordInjuryOnPlayer(p2);
};

const doInjury = async (
	ctx: WriteContext,
	p: InjuredGamePlayer,
	p2: Player,
	rng: Rng,
) => {
	const { pidsInjuredOneGameOrLess, injuryTexts, conditions } = ctx;
	const reaggravateExtraDays = await rollInjury(p, p2, rng);

	recordInjury(p, p2, pidsInjuredOneGameOrLess);
	const stopPlay = notifyUserOfInjury(p, p2, injuryTexts);

	p2.injury.score = await computeInjuryScore(p2);

	logInjuryEvent(p, p2, reaggravateExtraDays, p2.injury.score, conditions);

	return { ratingsLoss: maybeLoseRatings(p2, rng), stopPlay };
};

type QbResult = "W" | "L" | "OTL" | "T";

const findTopPasser = (players: GameResults["team"][number]["player"]) => {
	let maxStat = 0;
	let id;

	for (const p of players) {
		if (p.stat.pss > maxStat) {
			id = p.id;
			maxStat = p.stat.pss;
		}
	}
	return id;
};

const getQbResult = (
	winner: number | undefined,
	i: number,
	otl: boolean,
): QbResult => {
	if (winner === -1) {
		return "T";
	}
	if (winner === i) {
		return "W";
	}
	return otl ? "OTL" : "L";
};

// The quarterback of each team is the player with the most passing yards, and gets the game's result on his record
const getQbResults = (result: GameResults) => {
	const qbgResults = new Map<number, QbResult>();
	const winner = getWinner([result.team[0].stat, result.team[1].stat]);
	const otl = result.overtimes > 0 && g.get("otl", "current");

	for (const [i, t] of result.team.entries()) {
		const id = findTopPasser(t.player);

		if (id !== undefined) {
			qbgResults.set(id, getQbResult(winner, i, otl));
		}
	}
	return qbgResults;
};

// Stats are accumulated by dynamic keys from the box score, so the row is a generic record
type StatsRecord = Record<
	string,
	number | number[] | string | boolean | undefined
>;

const addStat = (ps: StatsRecord, key: string, stat: GamePlayer["stat"]) => {
	if (ps[key] === undefined) {
		ps[key] = 0;
	}

	if (key.endsWith("Lng")) {
		if (stat[key]! > (ps[key] as number)) {
			ps[key] = stat[key];
		}
	} else {
		ps[key] = (ps[key] as number) + stat[key]!;
	}
};

const addMaxStats = (
	ps: StatsRecord,
	stat: GamePlayer["stat"],
	gid: number,
) => {
	for (const [key, maxStatKey] of MAX_STATS) {
		const value = stat[maxStatKey];

		if (value !== undefined) {
			const current = ps[key] as number[] | undefined;
			// !ps[key] is for upgraded leagues
			if (!current || value > current[0]!) {
				ps[key] = [value, gid];
			}
		}
	}
};

const addPlayedGameStats = (
	ps: StatsRecord,
	p: GamePlayer,
	gid: number,
	qbResult: QbResult | undefined,
) => {
	for (const key of Object.keys(p.stat)) {
		addStat(ps, key, p.stat);
	}

	if (qbResult) {
		const key = `qb${qbResult}`;
		ps[key] = ((ps[key] as number | undefined) ?? 0) + 1;
	}

	addMaxStats(ps, p.stat, gid);
};

const updateStatsRow = (
	ps: StatsRecord,
	p: GamePlayer,
	t: GameResultTeam,
	result: GameResults,
	qbgResults: Map<number, QbResult>,
) => {
	// Update stats
	if (p.stat.gp > 0) {
		addPlayedGameStats(ps, p, result.gid, qbgResults.get(p.id));
	}

	if (
		ps.minAvailable !== undefined &&
		!p.injured &&
		p.injury.gamesRemaining === 0
	) {
		ps.minAvailable = (ps.minAvailable as number) + t.stat.min / 5;
	}
};

type WriteContext = {
	conditions: Conditions;
	playoffs: boolean;
	playersByPid: Record<number, Player>;
	playersToSave: Set<Player>;
	injuryTexts: string[];
	pidsInjuredOneGameOrLess: Set<number>;
	stopPlay: boolean;
};

const writeInjury = async (
	ctx: WriteContext,
	p: GamePlayer,
	p2: Player,
	rng: Rng,
) => {
	const output = await doInjury(ctx, p, p2, rng);

	if (output.stopPlay && !ctx.stopPlay) {
		sim.requestStop();
		ctx.stopPlay = true;
	}
	return output.ratingsLoss;
};

const ensureStatsRow = (
	ctx: WriteContext,
	p2: Player,
	tid: number,
	allStarGame: boolean,
) => {
	let psLatest = p2.stats.at(-1);

	// Previously we called addStatsRow when joining a team, but now we do it dynamically
	const addNewStatsRow =
		!statsRowIsCurrent(psLatest, tid, ctx.playoffs) && !allStarGame;
	if (addNewStatsRow) {
		addStatsRow(p2, g.get("season"), ctx.playoffs);
		psLatest = p2.stats.at(-1);
	}
	return { psLatest, addNewStatsRow };
};

const applyInjuryAndValue = async (
	ctx: WriteContext,
	p: GamePlayer,
	p2: Player,
	rng: Rng,
) => {
	let ratingsLoss = false;

	if (p.newInjury) {
		ratingsLoss = await writeInjury(ctx, p, p2, rng);
	}

	// Player value depends on ratings and regular season stats, neither of which can change in the playoffs (except for severe injuries)
	if (p.stat.min > 0 && (g.get("phase") !== PHASE.PLAYOFFS || ratingsLoss)) {
		await updateValues(p2);
	}
};

const markStatisticalFeat = async (
	ctx: WriteContext,
	result: GameResults,
	t: GameResultTeam,
	p: GamePlayer,
) => {
	const hasFeat = await checkStatisticalFeat(
		p.id,
		t.id,
		p,
		result,
		ctx.conditions,
	);
	if (hasFeat) {
		t.playerFeat = true;
	}
};

type ResultContext = {
	result: GameResults;
	allStarGame: boolean;
	qbgResults: Map<number, QbResult>;
	rng: Rng;
};

type PlayerGame = {
	t: GameResultTeam;
	p: GamePlayer;
	p2: Player;
	psLatest: Player["stats"][number] | undefined;
};

const writePlayedGame = async (
	ctx: WriteContext,
	rc: ResultContext,
	{ t, p, p2, psLatest }: PlayerGame,
) => {
	await markStatisticalFeat(ctx, rc.result, t, p);

	if (!rc.allStarGame) {
		// Row always exists here, because of addStatsRow above
		assertDefined(psLatest);

		updateStatsRow(psLatest as StatsRecord, p, t, rc.result, rc.qbgResults);
	}

	await applyInjuryAndValue(ctx, p, p2, rc.rng);

	ctx.playersToSave.add(p2);
};

const writePlayer = async (
	ctx: WriteContext,
	rc: ResultContext,
	t: GameResultTeam,
	p: GamePlayer,
) => {
	const p2 = ctx.playersByPid[p.id];
	if (!p2) {
		throw new Error("Invalid pid");
	}
	// For consistency across sports (since updatePlayer is always true in BBGM but not yet in other sports) we want to always call addStatsRow when necessary
	const row = ensureStatsRow(ctx, p2, t.id, rc.allStarGame);

	// Only need to write stats if player got minutes, except for minAvailable in BBGM
	if (p.stat.min > 0) {
		await writePlayedGame(ctx, rc, { t, p, p2, psLatest: row.psLatest });
	} else if (row.addNewStatsRow) {
		ctx.playersToSave.add(p2);
	}
};

const writeResultPlayers = async (ctx: WriteContext, result: GameResults) => {
	const rc: ResultContext = {
		result,
		allStarGame: isAllStarGame(result.team[0].id, result.team[1].id),
		qbgResults: getQbResults(result),
		rng: postGameRng(result.gid),
	};

	for (const i of [0, 1] as const) {
		const t = result.team[i];

		for (const p of t.player) {
			await writePlayer(ctx, rc, t, p);
		}
	}
};

const createWriteContext = async (conditions: Conditions) => ({
	conditions,
	playoffs: g.get("phase") === PHASE.PLAYOFFS,
	playersByPid: await idb.cache.players.getAllByKey(),
	playersToSave: new Set<Player>(),
	injuryTexts: [],
	pidsInjuredOneGameOrLess: new Set<number>(),
	stopPlay: false,
});

const writePlayerStats = async (
	results: GameResults[],
	conditions: Conditions,
) => {
	const ctx: WriteContext = await createWriteContext(conditions);

	for (const result of results) {
		await writeResultPlayers(ctx, result);
	}

	await idb.cache.players.putAll(ctx.playersToSave);

	return {
		injuryTexts: ctx.injuryTexts,
		pidsInjuredOneGameOrLess: ctx.pidsInjuredOneGameOrLess,
		stopPlay: ctx.stopPlay,
	};
};

export default writePlayerStats;
