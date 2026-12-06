import { mean, populationSd } from "@fne/kernel";
import type { Schedule, Team } from "./types.ts";

export type Count = { away: number; home: number };
export type Counts = Record<number, Count>;

export const SUMMARY_KEYS = [
	"total",
	"conf",
	"div",
	"beforeAllStarGame",
	"afterAllStarGame",
] as const;
export type SummaryKey = (typeof SUMMARY_KEYS)[number];

const emptyCounts = (teams: Team[]): Counts =>
	Object.fromEntries(teams.map((t) => [t.tid, { away: 0, home: 0 }]));

const bump = (counts: Counts, away: number, home: number) => {
	counts[away]!.away += 1;
	counts[home]!.home += 1;
};

export type Summary = {
	byCategory: Record<SummaryKey, Counts>;
	byOpponent: Record<number, Counts>;
	seenAllStarGame: boolean;
};

const addPairing = (
	summary: Summary,
	teamsByTid: Record<number, Team | undefined>,
	awayTid: number,
	homeTid: number,
) => {
	const home = teamsByTid[homeTid];
	const away = teamsByTid[awayTid];
	if (!home || !away) {
		return;
	}
	if (home.seasonAttrs.cid === away.seasonAttrs.cid) {
		bump(summary.byCategory.conf, awayTid, homeTid);
	}
	if (home.seasonAttrs.did === away.seasonAttrs.did) {
		bump(summary.byCategory.div, awayTid, homeTid);
	}
	summary.byOpponent[awayTid]![homeTid]!.away += 1;
	summary.byOpponent[homeTid]![awayTid]!.home += 1;
};

export const summarize = (
	schedule: Schedule,
	teams: Team[],
	teamsByTid: Record<number, Team | undefined>,
): Summary => {
	const summary: Summary = {
		byCategory: {
			total: emptyCounts(teams),
			conf: emptyCounts(teams),
			div: emptyCounts(teams),
			beforeAllStarGame: emptyCounts(teams),
			afterAllStarGame: emptyCounts(teams),
		},
		byOpponent: Object.fromEntries(
			teams.map((t) => [t.tid, emptyCounts(teams)]),
		),
		seenAllStarGame: false,
	};
	for (const game of schedule) {
		if (game.type === "allStarGame") {
			summary.seenAllStarGame = true;
		}
		if (game.type !== "game" && game.type !== "completed") {
			continue;
		}
		bump(summary.byCategory.total, game.awayTid, game.homeTid);
		addPairing(summary, teamsByTid, game.awayTid, game.homeTid);
		const phase = summary.seenAllStarGame
			? "afterAllStarGame"
			: "beforeAllStarGame";
		bump(summary.byCategory[phase], game.awayTid, game.homeTid);
	}
	return summary;
};

export const totalOf = (count: Count) => count.away + count.home;

// Since the figures are whole game counts, a spread under one game would flag every cell, so the spread is held to at least one
export const outlierOf = (values: number[]) => {
	const average = mean(values) ?? Number.NaN;
	const spread = Math.min(1, populationSd(values) ?? Number.NaN);
	return (value: number) => {
		if (value < average - spread) {
			return "worse" as const;
		}
		return value > average + spread ? ("better" as const) : undefined;
	};
};
