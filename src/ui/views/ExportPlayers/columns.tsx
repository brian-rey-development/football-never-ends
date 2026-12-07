import { Button, type Column } from "@fne/ui";
import { AbilityCell } from "../../components/ScoutedRange.tsx";
import { TeamCell } from "../../components/Cells.tsx";
import { copy } from "../../copy.ts";
import { rangeFromTuple } from "@fne/kernel";
import { nameOf, showsRatings, type Listed, type PlayerRow } from "./model.ts";

export type ListColumn = Column<Listed>;

const numberColumn: ListColumn = {
	key: "n",
	label: copy.exportPlayers.columns.number,
	ascendingFirst: true,
	cell: ({ n }) => n,
	sortValue: ({ n }) => n,
};

const playerColumn: ListColumn = {
	key: "player",
	...copy.terms.player,
	align: "left",
	fill: true,
	ascendingFirst: true,
	cell: ({ p }) => nameOf(p),
	sortValue: ({ p }) => nameOf(p),
};

const teamColumn = (season: number): ListColumn => ({
	key: "team",
	...copy.terms.team,
	align: "left",
	ascendingFirst: true,
	cell: ({ p }) =>
		p.tid >= 0 ? (
			<TeamCell tid={p.tid} name="abbrev" season={season} />
		) : (
			p.abbrev
		),
	sortValue: ({ p }) => p.abbrev,
});

const abilityColumn = (key: "ovr" | "pot", hidden: boolean): ListColumn => ({
	key,
	label: copy.exportPlayers.columns[key],
	align: "left",
	cell: ({ p }) =>
		showsRatings(p, hidden) ? (
			<AbilityCell
				range={rangeFromTuple(
					p.ratings[key],
					key === "ovr" ? p.ratings.ovrRange : p.ratings.potRange,
				)}
			/>
		) : null,
	sortValue: ({ p }) => p.ratings[key],
});

type Options = {
	season: number;
	challengeNoRatings: boolean;
	numbered?: boolean;
};

export const listColumns = (options: Options): ListColumn[] => [
	...(options.numbered ? [numberColumn] : []),
	playerColumn,
	{
		key: "pos",
		...copy.terms.pos,
		align: "left",
		ascendingFirst: true,
		cell: ({ p }) => p.ratings.pos,
		sortValue: ({ p }) => p.ratings.pos,
	},
	{
		key: "age",
		...copy.terms.age,
		ascendingFirst: true,
		cell: ({ p }) => p.age,
		sortValue: ({ p }) => p.age,
	},
	teamColumn(options.season),
	abilityColumn("ovr", options.challengeNoRatings),
	abilityColumn("pot", options.challengeNoRatings),
];

export const rowAction =
	(props: {
		label: string;
		tip: string;
		busy: boolean;
		onClick: (p: PlayerRow) => void;
	}) =>
	({ p }: Listed) => (
		<Button
			variant="quiet"
			title={props.tip}
			busy={props.busy}
			onClick={() => props.onClick(p)}
		>
			{props.label}
		</Button>
	);
