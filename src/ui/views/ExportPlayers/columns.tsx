import { Button, Checkbox, VisuallyHidden, type Column } from "@fne/ui";
import { AbilityCell } from "../../components/ScoutedRange.tsx";
import { TeamCell } from "../../components/Cells.tsx";
import { copy } from "../../copy.ts";
import { whenBlocked } from "../../util/whenBlocked.ts";
import { rangeFromTuple } from "@fne/kernel";
import { nameOf, showsRatings, type Listed, type PlayerRow } from "./model.ts";

export type ListColumn = Column<Listed>;

type Ticks = {
	ticked: ReadonlySet<number>;
	tick: (pid: number, on: boolean) => void;
	locked: (p: PlayerRow) => boolean;
};

const numberColumn: ListColumn = {
	key: "n",
	label: copy.exportPlayers.columns.number,
	ascendingFirst: true,
	cell: ({ n }) => n,
	sortValue: ({ n }) => n,
};

const playerColumn = ({ ticked, tick, locked }: Ticks): ListColumn => ({
	key: "player",
	...copy.terms.player,
	align: "left",
	fill: true,
	ascendingFirst: true,
	cell: ({ p }) => (
		<Checkbox
			label={nameOf(p)}
			checked={ticked.has(p.pid)}
			disabled={locked(p)}
			onChange={(on) => tick(p.pid, on)}
		/>
	),
	sortValue: ({ p }) => nameOf(p),
});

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

type Options = Ticks & {
	season: number;
	challengeNoRatings: boolean;
	numbered?: boolean;
	action: ListColumn;
};

export const listColumns = (options: Options): ListColumn[] => [
	...(options.numbered ? [numberColumn] : []),
	playerColumn(options),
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
	options.action,
];

export const rowButton = (props: {
	label: string;
	tip: string;
	busy: boolean;
	blocked?: (p: PlayerRow) => string | undefined;
	onClick: (p: PlayerRow) => void;
}): ListColumn => ({
	key: "action",
	label: <VisuallyHidden>{props.label}</VisuallyHidden>,
	cell: ({ p }) => (
		<Button
			title={props.tip}
			busy={props.busy}
			{...whenBlocked(props.blocked?.(p))}
			onClick={() => props.onClick(p)}
		>
			{props.label}
		</Button>
	),
});
