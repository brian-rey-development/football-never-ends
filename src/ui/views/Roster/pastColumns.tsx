import type { View } from "@fne/contract";
import type { Column, RowGroup, SortValue } from "@fne/ui";
import { CountryFlag } from "../../components/CountryFlag.tsx";
import { PlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import {
	RatingCell,
	ratingSortValue,
} from "../../components/RatingWithChange.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { copy } from "../../copy.ts";
import { getCols } from "../../util/getCols.ts";
import { helpers } from "../../util/helpers.ts";
import { groupLabel } from "./model.ts";

type Props = View<"roster">;
export type PastPlayer = Props["players"][number];

export const pastGroupOf = (p: PastPlayer): RowGroup => ({
	key: p.ratings.pos,
	label: groupLabel(p.ratings.pos),
});

const countryUrl = (p: PastPlayer) =>
	helpers.leagueUrl([
		"frivolities",
		"most",
		"country",
		window.encodeURIComponent(helpers.getCountry(p.born.loc)),
	]);

const nameColumn = (season: number): Column<PastPlayer> => ({
	key: "name",
	label: copy.terms.player.label,
	align: "left",
	fill: true,
	ascendingFirst: true,
	sortValue: (p) => `${p.lastName} ${p.firstName}`,
	cell: (p) => (
		<PlayerNameLabels
			pid={p.pid}
			injury={p.injury}
			jerseyNumber={p.stats.jerseyNumber}
			season={season}
			skills={p.ratings.skills}
			defaultWatch={p.watch}
			firstName={p.firstName}
			firstNameShort={p.firstNameShort}
			lastName={p.lastName}
			awards={p.awards}
			neverShowCountry
		/>
	),
});

const ratingColumn = (
	key: "ovr" | "pot",
	label: { label: string; tip: string },
	showRatings: (p: PastPlayer) => boolean,
): Column<PastPlayer> => ({
	key,
	...label,
	sortValue: (p) =>
		showRatings(p)
			? ratingSortValue({
					rating: p.ratings[key],
					change: p.ratings[key === "ovr" ? "dovr" : "dpot"],
				})
			: undefined,
	cell: (p) =>
		showRatings(p) ? (
			<RatingCell
				rating={p.ratings[key]}
				change={p.ratings[key === "ovr" ? "dovr" : "dpot"]}
				range={p.ratings[key === "ovr" ? "ovrRange" : "potRange"]}
			/>
		) : null,
});

const statColumn = (stat: Props["stats"][number]): Column<PastPlayer> => {
	const col = getCols([`stat:${stat}`])[0];
	return {
		key: `stat-${stat}`,
		label: col?.title ?? stat,
		tip: col?.desc,
		sortValue: (p): SortValue => {
			const value = p.stats[stat];
			return typeof value === "number" ? value : undefined;
		},
		cell: (p) => helpers.roundStat(p.stats[stat], stat),
	};
};

export const pastColumns = ({
	season,
	playoffs,
	stats,
	showRatings,
}: {
	season: number;
	playoffs: Props["playoffs"];
	stats: Props["stats"];
	showRatings: (p: PastPlayer) => boolean;
}): Column<PastPlayer>[] => [
	nameColumn(season),
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (p) => p.ratings.pos,
		cell: (p) => p.ratings.pos,
	},
	{
		key: "age",
		label: copy.terms.age.label,
		ascendingFirst: true,
		sortValue: (p) => p.age,
		cell: (p) => p.age,
	},
	ratingColumn("ovr", copy.roster.past.ovr, showRatings),
	ratingColumn("pot", copy.roster.past.pot, showRatings),
	{
		key: "years",
		...copy.roster.past.yearsWithTeam,
		sortValue: (p) => p.stats.yearsWithTeam,
		cell: (p) => (playoffs === "playoffs" ? null : p.stats.yearsWithTeam),
	},
	{
		key: "country",
		label: copy.roster.past.country,
		align: "left",
		sortValue: (p) => p.born.loc,
		cell: (p) => (
			<a href={countryUrl(p)}>
				<CountryFlag country={p.born.loc} />
			</a>
		),
	},
	...stats.map(statColumn),
	{
		key: "acquired",
		label: copy.roster.past.acquired,
		align: "left",
		wrap: true,
		cell: (p) => <SafeHtml dirty={p.latestTransaction} />,
	},
];
