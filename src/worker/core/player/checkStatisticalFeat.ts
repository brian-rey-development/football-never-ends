import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import { findStatisticalFeats } from "./findStatisticalFeats.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { GamePlayer, GameResults } from "../game/types.ts";
import getWinner from "../../../common/getWinner.ts";
import formatScoreWithShootout from "../../../common/formatScoreWithShootout.ts";
import { isAllStarGame } from "@fne/football";

type FeatContext = {
	pid: number;
	tid: number;
	p: GamePlayer;
	results: GameResults;
	conditions: Conditions;
};

const isAllStarResult = (results: GameResults) =>
	isAllStarGame(results.team[0].id, results.team[1].id);

// Fix team ID to actual team, not All-Star team
const getActualTid = async ({ pid, tid, results }: FeatContext) => {
	if (!isAllStarResult(results)) {
		return tid;
	}
	const allStars = await idb.cache.allStars.get(g.get("season"));
	const indTeam = tid === results.team[0].id ? 0 : 1;
	const entry = allStars?.teams[indTeam].find((p2) => p2.pid === pid);
	return entry ? entry.tid : tid;
};

const logFeat = async (ctx: FeatContext, text: string, score: number) => {
	const actualTid = await getActualTid(ctx);
	logEvent(
		{
			type: "playerFeat",
			text,
			showNotification: actualTid === g.get("userTid"),
			pids: [ctx.pid],
			tids: [actualTid],
			score,
		},
		ctx.conditions,
	);
};

const describeFeat = (stat: string, value: number) => {
	// Hacky way to convert "1 assists" into "an assist"
	if (value === 1 && stat.endsWith("s")) {
		const singular = stat.slice(0, -1);
		const vowels = ["a", "e", "i", "o", "u"];
		return `${vowels.includes(singular[0]!) ? "an" : "a"} ${singular}`;
	}

	return `${value} ${stat}`;
};

const joinFeatTexts = (featTexts: string[]) =>
	featTexts.length > 1
		? `${featTexts.slice(0, -1).join(", ")} and ${featTexts.at(-1)}`
		: (featTexts[0] ?? "");

const buildEndPart = (
	allStarGame: boolean,
	tied: boolean,
	won: boolean,
	opponentTid: number,
) => {
	if (allStarGame) {
		return `${tied ? "tie" : won ? "win" : "loss"} in the All-Star Game`;
	}
	return `${tied ? "tie with the" : won ? "win over the" : "loss to the"} ${
		g.get("teamInfoCache")[opponentTid]?.name
	}`;
};

type FeatGame = {
	i: 0 | 1;
	j: 0 | 1;
	scoreText: string;
	won: boolean;
	tied: boolean;
};

const gameLogUrl = ({ tid, results }: FeatContext) =>
	helpers.leagueUrl([
		"game_log",
		g.get("teamInfoCache")[tid]?.abbrev ?? "special",
		g.get("season"),
		results.gid,
	]);

const buildFeatText = (
	ctx: FeatContext,
	feats: Record<string, number>,
	game: FeatGame,
) => {
	const { pid, p, results } = ctx;
	const featTexts = Object.keys(feats).map((stat) =>
		describeFeat(stat, feats[stat]!),
	);
	const opponentTid = results.team[game.j].id;
	const allStar = isAllStarResult(results);
	const endPart = buildEndPart(allStar, game.tied, game.won, opponentTid);
	const article = results.team[game.i].stat.pts.toString().startsWith("8")
		? "an"
		: "a";
	const playerLink = `<a href="${helpers.leagueUrl(["player", pid])}">${p.name}</a>`;
	return `${playerLink} had <a href="${gameLogUrl(ctx)}">${joinFeatTexts(featTexts)}</a> in ${article} ${game.scoreText} ${endPart}.`;
};

const saveFeat = async (ctx: FeatContext, game: FeatGame) => {
	const { pid, tid, p, results } = ctx;
	await idb.cache.playerFeats.add({
		pid,
		name: p.name,
		pos: p.pos,
		season: g.get("season"),
		tid,
		oppTid: results.team[game.j].id,
		playoffs: g.get("phase") === PHASE.PLAYOFFS,
		gid: results.gid,
		stats: p.stat,
		score: game.scoreText,
		overtimes: results.overtimes,
		numPeriods: g.get("numPeriods"),
		result: game.tied ? "T" : game.won ? "W" : "L",
	});
};

const getFeatGame = (tid: number, results: GameResults): FeatGame => {
	const [i, j] =
		results.team[0].id === tid ? ([0, 1] as const) : ([1, 0] as const);
	const winner = getWinner([results.team[0].stat, results.team[1].stat]);
	return {
		i,
		j,
		won: winner === i,
		tied: winner === -1,
		scoreText: formatScoreWithShootout(
			results.team[i].stat,
			results.team[j].stat,
		),
	};
};

// Skipped for very short games
const checkStatisticalFeat = async (
	pid: number,
	tid: number,
	p: GamePlayer,
	results: GameResults,
	conditions: Conditions,
) => {
	if (helpers.quarterLengthFactor() <= 0.01) {
		return false;
	}
	const { score, feats } = findStatisticalFeats(p);
	if (!feats) {
		return false;
	}
	const ctx = { pid, tid, p, results, conditions };
	const game = getFeatGame(tid, results);
	await logFeat(ctx, buildFeatText(ctx, feats, game), score);
	await saveFeat(ctx, game);
	return true;
};

export default checkStatisticalFeat;
