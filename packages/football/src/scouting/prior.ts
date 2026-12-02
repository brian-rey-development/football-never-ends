import type { PlayerRatings } from "../types.ts";
import { getPriorAge } from "./priorAge.ts";
import { ALL_POSITIONS } from "./priorGroup.ts";
import {
	SCOUTING_PRIOR_FIRST_AGE,
	SCOUTING_PRIOR_TABLE,
} from "../generated/scoutingPriorTable.ts";
import type { ScoutingPlayer } from "./types.ts";

type Series = {
	ovrMean: readonly number[];
	ovrSd: readonly number[];
	potMean: readonly number[];
	potSd: readonly number[];
};

const TABLE: Record<string, Series> = SCOUTING_PRIOR_TABLE.football;

export type Prior = { mean: number; sd: number };

export type PlayerPrior = { ovr: Prior; pot: Prior };

// A player who has not played a season in the league yet is a prospect of a draft class, and the draft class is everybody who could be drafted, where a league holds the ones who were
const getKind = (
	p: Pick<ScoutingPlayer, "draft">,
	row: Pick<PlayerRatings, "season">,
) => (p.draft.year >= row.season ? "prospect" : "pro");

const getSeries = (kind: string, pos: string) =>
	TABLE[`${kind}:${pos}`] ?? TABLE[`${kind}:${ALL_POSITIONS}`]!;

// What is known of a player before anyone has looked at him, from his age, position and whether he is still to be drafted. The table is of leagues the game made, and nothing of the league being played is read.
export const getPlayerPrior = (
	p: Pick<ScoutingPlayer, "born" | "draft">,
	row: Pick<PlayerRatings, "season" | "pos">,
	currentSeason: number,
): PlayerPrior => {
	const series = getSeries(getKind(p, row), row.pos);
	const index = Math.max(
		0,
		Math.min(
			series.ovrMean.length - 1,
			getPriorAge(p, row, currentSeason) - SCOUTING_PRIOR_FIRST_AGE,
		),
	);
	return {
		ovr: { mean: series.ovrMean[index]!, sd: series.ovrSd[index]! },
		pot: { mean: series.potMean[index]!, sd: series.potSd[index]! },
	};
};
