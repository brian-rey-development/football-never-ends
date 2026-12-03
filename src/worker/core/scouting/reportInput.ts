import {
	COMPOSITE_WEIGHTS,
	getPositionComposites,
	compositeRating,
} from "@fne/football";
import type { RatingKey } from "@fne/football";
import type { RatingsEstimate } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { getConsensusEstimate } from "../player/teamPerception.ts";
import type { CompositeNorm, ReportInput } from "./reportText.ts";

const getComposites = (pos: string): string[] =>
	getPositionComposites(pos) ??
	Object.entries(COMPOSITE_WEIGHTS)
		.filter(([, weight]) => weight.skill !== undefined)
		.map(([key]) => key);

const PERCENT = 100;

// Composite ratings of a rating set, on the 0-100 scale, for the composites that matter at a position
const computeComposites = (
	ratings: Record<RatingKey, number>,
	pos: string,
): Record<string, number> => {
	const out: Record<string, number> = {};
	for (const key of getComposites(pos)) {
		const weight = COMPOSITE_WEIGHTS[key];
		if (weight) {
			out[key] =
				PERCENT * compositeRating(ratings, weight.ratings, weight.weights);
		}
	}
	return out;
};

type Accumulator = Record<
	string,
	{ sum: number; sumSquares: number; n: number }
>;

const addToAccumulator = (
	byPos: Record<string, Accumulator>,
	pos: string,
	composites: Record<string, number>,
) => {
	const acc = (byPos[pos] ??= {});
	for (const [key, value] of Object.entries(composites)) {
		const entry = (acc[key] ??= { sum: 0, sumSquares: 0, n: 0 });
		entry.sum += value;
		entry.sumSquares += value * value;
		entry.n += 1;
	}
};

const toNorms = (acc: Accumulator): Record<string, CompositeNorm> => {
	const norms: Record<string, CompositeNorm> = {};
	for (const [key, { sum, sumSquares, n }] of Object.entries(acc)) {
		const mean = sum / n;
		norms[key] = {
			mean,
			sd: Math.sqrt(Math.max(0, sumSquares / n - mean * mean)),
		};
	}
	return norms;
};

const loadRosteredPlayers = () =>
	idb.cache.players.indexGetAll("playersByTid", [0, Infinity]);

const accumulatePlayers = (players: Player[]) => {
	const accumulators: Record<string, Accumulator> = {};
	for (const p of players) {
		const row = p.ratings.at(-1);
		if (row === undefined) {
			continue;
		}
		const ratings = getConsensusEstimate(p).ratings;
		addToAccumulator(
			accumulators,
			row.pos,
			computeComposites(ratings, row.pos),
		);
	}
	return accumulators;
};

const computeNormsByPos = (players: Player[]) => {
	const byPos: Record<string, Record<string, CompositeNorm>> = {};
	for (const [pos, acc] of Object.entries(accumulatePlayers(players))) {
		byPos[pos] = toNorms(acc);
	}
	return byPos;
};

// League norms from what the market believes of each player, because a norm taken from the stored ratings would carry the truth of every player into the words of a report. They are worked out once per league, season and phase, and only when a report is first written.
const loadNorms = async () => {
	const key = `${g.get("lid")}:${g.get("season")}:${g.get("phase")}`;
	if (local.scoutingNorms.key === key) {
		return local.scoutingNorms.byPos;
	}

	const byPos = computeNormsByPos(await loadRosteredPlayers());
	local.scoutingNorms = { key, byPos };
	return byPos;
};

// A report is only written from an estimate that has its intervals, and that has them for potential too, which is true once the report itself is counted
export const requireDefined = <T>(value: T | undefined, name: string): T => {
	if (value === undefined) {
		throw new Error(`The estimate has no ${name}`);
	}
	return value;
};

const requireIntervals = (estimate: RatingsEstimate) => ({
	ovrRange: requireDefined(estimate.ovrRange, "ovrRange"),
	ovrSd: requireDefined(estimate.ovrSd, "ovrSd"),
	potRange: requireDefined(estimate.potRange, "potRange"),
});

export const buildReportInput = async (
	p: Pick<Player, "pid">,
	pos: string,
	reportIndex: number,
	estimate: RatingsEstimate,
): Promise<ReportInput> => {
	const norms = (await loadNorms())[pos] ?? {};
	return {
		...requireIntervals(estimate),
		pid: p.pid,
		reportIndex,
		pos,
		composites: computeComposites(estimate.ratings, pos),
		norms,
		ovr: estimate.ovr,
		pot: estimate.pot,
		agreement: estimate.agreement,
	};
};
