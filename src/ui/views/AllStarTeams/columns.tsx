import type { View } from "@fne/contract";
import { Icon, StateMark, Tag, type Column } from "@fne/ui";
import { formatRatingRange } from "../../../common/ratingRange.ts";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { helpers } from "../../util/helpers.ts";

export type AllStarPlayer = View<"allStarTeams">["teams"][number][number];

export type AllStarRow = { p: AllStarPlayer; rank: number };

type ColumnOptions = {
	season: number;
	numbered: boolean;
	showRatings: boolean;
};

// Players can be missing from a roster when one was deleted after the draft
export const allStarRows = (players: readonly (AllStarPlayer | undefined)[]) =>
	players
		.filter((p) => p !== undefined)
		.map((p, i): AllStarRow => ({ p, rank: i + 1 }));

const PlayerMarks = ({ p }: { p: AllStarPlayer }) => (
	<>
		{p.watch > 0 ? (
			<StateMark icon="starFilled" label={copy.market.marks.watching} />
		) : null}
		{p.injury.gamesRemaining > 0 ? (
			<>
				{" "}
				<Tag tone="alert">
					<Icon name="injury" />
					{fill(copy.market.marks.out, { games: p.injury.gamesRemaining })}
				</Tag>
			</>
		) : null}
	</>
);

const rankColumn: Column<AllStarRow> = {
	key: "rank",
	label: copy.allStarTeams.columns.rank,
	ascendingFirst: true,
	cell: (row) => row.rank,
	sortValue: (row) => row.rank,
};

const playerColumn: Column<AllStarRow> = {
	key: "player",
	...copy.terms.player,
	align: "left",
	fill: true,
	ascendingFirst: true,
	cell: ({ p }) => (
		<PlayerCell
			pid={p.pid}
			name={p.name}
			marks={<PlayerMarks p={p} />}
			sub={[p.bestPos]}
		/>
	),
	sortValue: ({ p }) => p.name,
};

const teamColumn = (season: number): Column<AllStarRow> => ({
	key: "team",
	...copy.terms.team,
	align: "left",
	ascendingFirst: true,
	cell: ({ p }) => (
		<a href={helpers.leagueUrl(["roster", `${p.abbrev}_${p.tid}`, season])}>
			{p.abbrev}
		</a>
	),
	sortValue: ({ p }) => p.abbrev,
});

export const allStarColumns = ({
	season,
	numbered,
	showRatings,
}: ColumnOptions): Column<AllStarRow>[] => [
	...(numbered ? [rankColumn] : []),
	playerColumn,
	teamColumn(season),
	{
		key: "age",
		...copy.terms.age,
		ascendingFirst: true,
		cell: ({ p }) => p.age,
		sortValue: ({ p }) => p.age,
	},
	...(showRatings
		? [
				{
					key: "ovr",
					...copy.terms.abilityRange,
					cell: ({ p }: AllStarRow) =>
						formatRatingRange(p.ratings.ovr, p.ratings.ovrRange),
					sortValue: ({ p }: AllStarRow) => p.ratings.ovr,
				},
			]
		: []),
	{
		key: "selections",
		...copy.allStarTeams.columns.selections,
		cell: ({ p }) => p.numAllStar,
		sortValue: ({ p }) => p.numAllStar,
	},
	{
		key: "keyStats",
		...copy.allStarTeams.columns.keyStats,
		align: "left",
		cell: ({ p }) => p.stats.keyStats,
	},
];
