import type { DraftTargets, Pick } from "./draftTargets.ts";

type BaselinePlayer = {
	born: { year: number };
	college: string;
	draft: { year: number; round: number; pick: number };
	ratings: { pos: string }[];
	stats: { season: number; playoffs: boolean; av?: number; gs?: number }[];
};

const STARTS_FOR_A_SEASON = 9;

const seasonsStarted = (stats: BaselinePlayer["stats"]) => {
	const starts = new Map<number, number>();
	for (const row of stats) {
		starts.set(row.season, (starts.get(row.season) ?? 0) + (row.gs ?? 0));
	}
	return [...starts.values()].filter((gs) => gs >= STARTS_FOR_A_SEASON).length;
};

// The game labels a draft by the season that just ended and its rookies play the season after, while a real draft is held in the year its rookies play. Ages are compared in the rookie season, so a game pick is a year older than his draft year says.
const ROOKIE_SEASON_AFTER_DRAFT = 1;

export const toBaselinePick = (
	p: BaselinePlayer,
	numTeams: number,
): Pick | undefined => {
	if (p.draft.round < 1) {
		return undefined;
	}
	const regular = p.stats.filter((row) => !row.playoffs);
	return {
		season: p.draft.year,
		round: p.draft.round,
		pick: (p.draft.round - 1) * numTeams + p.draft.pick,
		position: p.ratings[0]?.pos ?? "",
		college: p.college,
		age: p.draft.year + ROOKIE_SEASON_AFTER_DRAFT - p.born.year,
		careerValue: regular.reduce((total, row) => total + (row.av ?? 0), 0),
		seasonsStarted: seasonsStarted(regular),
	};
};

// A simulated league has no programs, decades or undrafted signings to measure, so the other figures of DraftTargets would be noise in the baseline file
export const baselineFigures = (targets: DraftTargets) => ({
	picksPerDraft: targets.picksPerDraft,
	ageShare: targets.ageShare,
	orderVsCareer: targets.orderVsCareer,
	outcomesByRound: targets.outcomesByRound,
});
