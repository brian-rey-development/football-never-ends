import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

export type HistoryView = View<"historyAll">;
export type SeasonRow = HistoryView["seasons"][number];
export type Finalist = NonNullable<SeasonRow["champ"]>;
export type Winner = SeasonRow["awards"][number];

const nthTime = (count: number) =>
	fill(copy.league.shared.nthTime, { ordinal: helpers.ordinal(count) });

export const finalistName = (t: Finalist) =>
	t.missing ? t.region : `${t.region} ${t.name}`;

// The count is how many titles the team had won by that season, so the first one needs no mention
export const finalistNote = (t: Finalist) => {
	if (t.missing) {
		return undefined;
	}
	const parts = [
		helpers.formatRecord(t),
		t.seed === undefined
			? undefined
			: fill(copy.historyAll.seed, { seed: t.seed }),
		t.count > 1 ? nthTime(t.count) : undefined,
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

export const summaryItems = (
	seasons: SeasonRow[],
	userTid: number,
): StatItem[] => {
	const done = played(seasons).toSorted((a, b) => b.season - a.season);
	const mine = done.filter((row) => row.champ.tid === userTid);
	const top = mostTitles(seasons);
	return [
		{
			label: copy.historyAll.summary.yourTitles,
			value: mine.length,
			note: mine[0]
				? fill(copy.historyAll.summary.lastIn, { season: mine[0].season })
				: undefined,
		},
		{
			label: copy.historyAll.summary.mostTitles,
			value: top ? finalistName(top.team) : copy.league.shared.noneYet,
			note: top
				? countText(top.titles, copy.league.shared.nouns.title)
				: undefined,
		},
		{ label: copy.historyAll.summary.seasonsCompleted, value: done.length },
	];
};
