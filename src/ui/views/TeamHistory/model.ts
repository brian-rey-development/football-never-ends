import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { PLAYER } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import type { DetailPair, StatItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

export type TeamHistoryView = View<"teamHistory">;
export type SeasonEntry = TeamHistoryView["history"][number];
export type FranchisePlayer = TeamHistoryView["players"][number];
export type Scope = "all" | "gm";
export type RetiredRow = TeamHistoryView["retiredJerseyNumbers"][number] & {
	index: number;
};

export const retiredRows = (view: TeamHistoryView): RetiredRow[] =>
	view.retiredJerseyNumbers.map((row, index) => ({ ...row, index }));

type Totals = Pick<
	TeamHistoryView,
	| "bestRecord"
	| "championships"
	| "finalsAppearances"
	| "playoffAppearances"
	| "totalLost"
	| "totalOtl"
	| "totalTied"
	| "totalWinp"
	| "totalWon"
	| "worstRecord"
> & { numSeasons: number };

export const totalsFor = (view: TeamHistoryView, scope: Scope): Totals =>
	scope === "gm" && view.userTotals
		? view.userTotals
		: { ...view, numSeasons: view.history.length };

const recordOf = (r: {
	won: number;
	lost: number;
	tied?: number;
	otl?: number;
}) => helpers.formatRecord(r);

export const summaryItems = (totals: Totals): StatItem[] => [
	{
		label: copy.terms.record.label,
		value: recordOf({
			won: totals.totalWon,
			lost: totals.totalLost,
			tied: totals.totalTied,
			otl: totals.totalOtl,
		}),
		note: fill(copy.teamHistory.summary.recordNote, {
			winp: helpers.roundWinp(totals.totalWinp),
			seasons: countText(totals.numSeasons, copy.league.shared.nouns.season),
		}),
	},
	{ label: copy.terms.playoffs.label, value: totals.playoffAppearances },
	{ label: copy.league.shared.finals, value: totals.finalsAppearances },
	{ label: copy.terms.titles.label, value: totals.championships },
	{
		label: copy.terms.bestSeason.label,
		value: totals.bestRecord
			? recordOf(totals.bestRecord)
			: copy.league.shared.none,
		note: totals.bestRecord ? String(totals.bestRecord.season) : undefined,
	},
	{
		label: copy.teamHistory.summary.worstSeason,
		value: totals.worstRecord
			? recordOf(totals.worstRecord)
			: copy.league.shared.none,
		note: totals.worstRecord ? String(totals.worstRecord.season) : undefined,
	},
];

const FACTS_PER_ROW = 3;

// The totals as labeled facts for the franchise band, in two rows so the long record line does not crowd the rest
export const summaryPairs = (totals: Totals): DetailPair[][] => {
	const pairs = summaryItems(totals).map(({ label, value, note }) => ({
		label,
		value: note ? `${value} (${note})` : value,
	}));
	return [pairs.slice(0, FACTS_PER_ROW), pairs.slice(FACTS_PER_ROW)];
};

export type Franchise = NonNullable<TeamHistoryView["franchise"]>;

const joinList = (items: readonly (string | number)[]) => items.join(", ");

export const franchiseStats = (f: Franchise): StatItem[] => {
	const text = copy.teamHistory.franchise;
	return [
		{ label: text.founded, value: f.founded },
		{
			label: text.superBowls,
			value: f.superBowls.length,
			note: f.superBowls.length > 0 ? joinList(f.superBowls) : undefined,
		},
		...(f.earlierTitles.length > 0
			? [
					{
						label: text.earlierTitles,
						tip: text.earlierTitlesTip,
						value: f.earlierTitles.length,
						note: joinList(f.earlierTitles),
					},
				]
			: []),
		{ label: text.conferenceTitles, value: f.conferenceTitles },
		{ label: text.playoffTrips, value: f.playoffAppearances },
		{
			label: text.lastPlayoffs,
			value: f.lastPlayoffs ?? copy.league.shared.none,
		},
		{
			label: text.winPct,
			tip: text.winPctTip,
			value: helpers.roundWinp(f.winPct),
		},
	];
};

// Hall of Famers made in this league join the real legends, most recent inductees last
export const franchiseDetails = (
	f: Franchise,
	players: readonly FranchisePlayer[],
): StatItem[] => {
	const text = copy.teamHistory.franchise;
	const inducted = players
		.filter((p) => p.hof)
		.map((p) => `${p.firstName} ${p.lastName}`);
	return [
		{ label: text.legends, value: joinList([...f.legends, ...inducted]) },
		{ label: text.alsoKnownAs, value: joinList(f.formerNames) },
	].filter((item) => item.value !== "");
};

export const isTitle = (h: SeasonEntry) =>
	h.playoffRoundsWon === h.numPlayoffRounds;

export const seasonsFor = (view: TeamHistoryView, scope: Scope) => {
	const mine = new Set(view.userSeasons);
	return scope === "gm"
		? view.history.filter((h) => mine.has(h.season))
		: [...view.history, ...view.realHistory];
};

// keyStats is text, every other career stat is a number
export const careerStat = (p: FranchisePlayer, stat: string) => {
	const value: unknown = (p.careerStats as Record<string, unknown>)[stat];
	return typeof value === "number" ? value : undefined;
};

// Current players are already tinted, so only where a former player went is spelled out
export const statusOf = (p: FranchisePlayer, tid: number) => {
	if (p.hof) {
		return copy.league.shared.hallOfFame;
	}
	return p.tid > PLAYER.RETIRED && p.tid !== tid
		? copy.teamHistory.activeElsewhere
		: undefined;
};

const gamesOf = (h: SeasonEntry) =>
	h.won + h.lost + (h.tied ?? 0) + (h.otl ?? 0);

export const hasPlayed = (h: SeasonEntry) => gamesOf(h) > 0;

// Ties count as half a win and overtime losses as losses
export const winPct = (h: SeasonEntry) =>
	(h.won + 0.5 * (h.tied ?? 0)) / gamesOf(h);
