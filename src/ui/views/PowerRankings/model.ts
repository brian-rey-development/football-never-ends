import { median, snapRange } from "@fne/kernel";
import {
	POSITIONS,
	formatOdds,
	getOddsSortValue,
	GRADE_STEP,
} from "@fne/football";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";
import { rangeOf } from "../../util/gradeText.ts";
import { recordText, type DetailPair } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

export type RankingsView = View<"powerRankings">;
export type RankedTeam = RankingsView["teams"][number];
export type Health = "healthy" | "today";
type OddsKind = "playoffs" | "title";

// Returners are covered by the skill positions they come from, so they get no rank of their own
export const UNIT_KEYS = POSITIONS.filter(
	(pos) => pos !== "KR" && pos !== "PR",
);

export const teamName = (t: RankedTeam) =>
	`${t.seasonAttrs.region} ${t.seasonAttrs.name}`;

export const recordOf = (t: RankedTeam) =>
	recordText(t.seasonAttrs.won, t.seasonAttrs.lost, t.seasonAttrs.tied);

export const unitRanks = (t: RankedTeam, health: Health) =>
	health === "healthy" ? t.powerRankings.other : t.powerRankings.otherCurrent;

export const oddsOf = (view: RankingsView, tid: number, kind: OddsKind) =>
	view.teamOdds?.[tid]?.[kind];

export const oddsText = (view: RankingsView, tid: number, kind: OddsKind) => {
	const odds = oddsOf(view, tid, kind);
	return odds ? formatOdds(odds.prob, odds.resolved) : "";
};

const ratingRank = (teams: RankedTeam[], t: RankedTeam) =>
	teams.filter((other) => other.powerRankings.ovr > t.powerRankings.ovr)
		.length + 1;

const ratingText = (t: RankedTeam) => rangeOf(t.powerRankings.ovrRange);

const ratingRankOf = (view: RankingsView, user: RankedTeam) =>
	fill(copy.powerRankings.facts.ratingValue, {
		rating: ratingText(user),
		rank: helpers.ordinal(ratingRank(view.teams, user)),
		count: view.teams.length,
	});

const oddsFacts = (view: RankingsView, user: RankedTeam): DetailPair[] =>
	view.teamOddsAvailable
		? [
				{
					label: copy.powerRankings.facts.playoffOdds,
					value: oddsText(view, user.tid, "playoffs"),
				},
				{
					label: copy.powerRankings.facts.titleOdds,
					value: oddsText(view, user.tid, "title"),
				},
			]
		: [];

// The user's own standing with its place among the league, so the table below reads against a known point
export const factsOf = (view: RankingsView, userTid: number): DetailPair[] => {
	const user = view.teams.find((t) => t.tid === userTid);
	if (!user) {
		return [];
	}
	return [
		{
			label: copy.powerRankings.facts.rank,
			value: fill(copy.powerRankings.facts.rankValue, {
				rank: helpers.ordinal(user.powerRankings.rank),
				count: view.teams.length,
			}),
		},
		{
			label: copy.powerRankings.facts.rating,
			value: ratingRankOf(view, user),
			tip: copy.powerRankings.columns.ratingTip,
		},
		...oddsFacts(view, user),
	];
};

const mean = (values: readonly number[]) =>
	values.length === 0
		? undefined
		: values.reduce((sum, v) => sum + v, 0) / values.length;

export const leagueAverages = (view: RankingsView) => ({
	margin: mean(view.teams.map((t) => t.stats.mov)),
	age: mean(
		view.teams.flatMap((t) =>
			t.powerRankings.avgAge === undefined ? [] : [t.powerRankings.avgAge],
		),
	),
});

export const oddsSortValue = (
	view: RankingsView,
	t: RankedTeam,
	kind: OddsKind,
) => {
	const odds = oddsOf(view, t.tid, kind);
	return odds ? getOddsSortValue(odds.prob, odds.resolved) : undefined;
};

// Sorting follows the range the table shows, so teams with the same range keep their power ranking order instead of an order the page can't explain
export const visibleRating = (t: RankedTeam) => {
	const range = t.powerRankings.ovrRange;
	return range ? (range[0] + range[1]) / 2 : t.powerRankings.ovr;
};

export type RatingDot = {
	tid: number;
	x: number;
	y: number;
	range: readonly [number, number];
};

// Dots sit at the middle of the range the table prints, rounded to five, so the chart never places a team more finely than the scouts report
export const ratingDots = (view: RankingsView): RatingDot[] =>
	view.teams.flatMap((t) => {
		const raw = t.powerRankings.ovrRange;
		if (!raw) {
			return [];
		}
		const range = snapRange({ lo: raw[0], hi: raw[1] }, GRADE_STEP);
		const x = (range[0] + range[1]) / 2;
		return [{ tid: t.tid, x, y: t.stats.mov, range }];
	});

export const middleOf = (dots: readonly RatingDot[], read: "x" | "y") =>
	median(dots.map((dot) => dot[read])) ?? Number.NaN;

// A team that has not played has no margin to set against its rating
export const hasMargins = (view: RankingsView) =>
	view.teams.some((t) => t.stats.gp > 0);
