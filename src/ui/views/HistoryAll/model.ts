import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

export type HistoryView = View<"historyAll">;
export type SeasonRow = HistoryView["seasons"][number];
export type Finalist = NonNullable<SeasonRow["champ"]>;
export type Winner = SeasonRow["awards"][number];

const nthTime = (count: number) =>
	fill(copy.league.shared.nthTime, { ordinal: helpers.ordinal(count) });

export const finalistName = (t: Finalist) =>
	t.missing ? t.region : `${t.region} ${t.name}`;

// The count is how many times the team had reached this place by that season, so the first one needs no mention
export const finalistNote = (t: Finalist, showCount = true) => {
	if (t.missing) {
		return undefined;
	}
	const parts = [
		helpers.formatRecord(t),
		t.seed === undefined
			? undefined
			: fill(copy.historyAll.seed, { seed: t.seed }),
		showCount && t.count > 1 ? nthTime(t.count) : undefined,
	];
	return parts.filter(Boolean).join(", ");
};

export const winnerNote = (w: Winner) =>
	[w.pos, w.abbrev, w.count > 1 ? nthTime(w.count) : undefined]
		.filter(Boolean)
		.join(", ");

export const awardWinner = (row: SeasonRow, shortName: string) =>
	row.awards.find((w) => w.awardShortName === shortName);

const played = (seasons: SeasonRow[]) =>
	seasons.filter((row): row is SeasonRow & { champ: Finalist } =>
		Boolean(row.champ),
	);

const mostTitles = (seasons: SeasonRow[]) => {
	const counts = Map.groupBy(played(seasons), (row) => row.champ.tid);
	return [...counts.values()]
		.map((rows) => ({ team: rows[0]!.champ, titles: rows.length }))
		.toSorted((a, b) => b.titles - a.titles)[0];
};

export const summaryPairs = (
	seasons: SeasonRow[],
	userTid: number,
): DetailPair[] => {
	const done = played(seasons).toSorted((a, b) => b.season - a.season);
	const mine = done.filter((row) => row.champ.tid === userTid);
	const top = mostTitles(seasons);
	return [
		{
			label: copy.historyAll.summary.yourTitles,
			value: mine[0]
				? fill(copy.historyAll.summary.yourTitlesValue, {
						count: mine.length,
						season: mine[0].season,
					})
				: mine.length,
		},
		{
			label: copy.historyAll.summary.mostTitles,
			value: top
				? fill(copy.historyAll.summary.mostTitlesValue, {
						name: finalistName(top.team),
						titles: countText(top.titles, copy.league.shared.nouns.title),
					})
				: copy.league.shared.noneYet,
		},
		{ label: copy.historyAll.summary.seasonsCompleted, value: done.length },
	];
};
