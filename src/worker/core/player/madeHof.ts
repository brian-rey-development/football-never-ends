import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";

const getMostCommonPos = (ratings: { pos: string }[]) => {
	const counts = new Map<string, number>();
	for (const { pos } of ratings) {
		counts.set(pos, (counts.get(pos) ?? 0) + 1);
	}

	let best: [string, number] | undefined;
	for (const entry of counts) {
		if (!best || entry[1] > best[1]) {
			best = entry;
		}
	}
	return best?.[0];
};

/**
 * Goals
 * QB: 100 per 100 yrs
 * RB: 25 per 100 yrs
 * WR: 50 per 100 yrs
 * TE: 25 per 100 yrs
 * OL: 25 per 100 yrs
 * DL: 50 per 100 yrs
 * LB: 50 per 100 yrs
 * S: 25 per 100 yrs
 * CB: 25 per 100 yrs
 */
const DEFAULT_THRESHOLD = 100;

const POSITION_THRESHOLDS = new Map([
	["QB", 130],
	["RB", 95],
	["WR", 115],
	["TE", 60],
	["OL", 150],
	["DL", 140],
	["LB", 130],
	["S", 80],
	["CB", 95],
]);

export const getThreshold = (pos?: string) =>
	POSITION_THRESHOLDS.get(pos ?? "") ?? DEFAULT_THRESHOLD;

// Career total and "dominance factor" DF (top 5 years - 35), for AVs sorted in descending order. The fudge factor is for players generated when the league started
const sumCareerAvs = (avs: number[], fudgeSeasons: number) => {
	let total = 0;
	let df = -35;
	for (const [i, av] of avs.entries()) {
		total += av;
		if (i < 5) {
			df += av;
		}
	}
	if (fudgeSeasons > 0 && avs[0] !== undefined) {
		total += avs[0] * fudgeSeasons;
	}
	return { total, df };
};

const madeHof = (p: PlayerWithoutKey): boolean => {
	// No playoff stats, because AV is scaled strangely there
	const avs = p.stats
		.filter((ps) => !ps.playoffs)
		.map((ps) => ps.av ?? 0)
		.sort((a, b) => b - a);
	const fudgeSeasons = g.get("startingSeason") - p.draft.year - 7;
	const { total, df } = sumCareerAvs(avs, fudgeSeasons);

	const threshold = getThreshold(getMostCommonPos(p.ratings));
	return (
		total + df >
		threshold * helpers.gameAndSeasonLengthScaleFactor() * g.get("hofFactor")
	);
};

export default madeHof;
