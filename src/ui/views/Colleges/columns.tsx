import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { getCols } from "../../util/getCols.ts";
import { CountryFlag } from "../../components/CountryFlag.tsx";
import type { Column } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { statusText } from "../Most/model.ts";
import {
	MOST_TYPES,
	GROUP_LABELS,
	groupName,
	perPlayer,
	type Group,
	type GroupType,
	type GroupsView,
} from "./model.ts";

const groupColumn = (type: GroupType): Column<Group> => ({
	key: "group",
	label: GROUP_LABELS[type],
	align: "left",
	sortValue: (g) => g.name,
	ascendingFirst: true,
	cell: (g) => (
		<a
			href={helpers.leagueUrl([
				"frivolities",
				"most",
				MOST_TYPES[type],
				window.encodeURIComponent(g.name),
			])}
		>
			{type === "country" ? (
				<>
					<CountryFlag country={g.name} />{" "}
				</>
			) : null}
			{groupName(type, g)}
		</a>
	),
});

const BestCell = ({
	g,
	abbrevOf,
}: {
	g: Group;
	abbrevOf: (tid: number) => string | undefined;
}) => (
	<PlayerCell
		pid={g.p.pid}
		name={fullName(g.p)}
		sub={[g.p.bestPos, abbrevOf(g.p.legacyTid), statusText(g.p)]}
	/>
);

export const columns = (
	type: GroupType,
	view: GroupsView,
	abbrevOf: (tid: number) => string | undefined,
): Column<Group>[] => {
	const stat = getCols([`stat:${view.displayStat}`])[0]!;
	return [
		groupColumn(type),
		{
			key: "players",
			label: copy.terms.players.label,
			sortValue: (g) => g.numPlayers,
			cell: (g) => g.numPlayers,
		},
		{
			key: "active",
			label: copy.colleges.columns.active,
			sortValue: (g) => g.numActivePlayers,
			cell: (g) => g.numActivePlayers,
		},
		...(type === "jerseyNumbers"
			? [
					{
						key: "retired",
						label: copy.colleges.columns.retired,
						tip: copy.colleges.columns.retiredTip,
						sortValue: (g: Group) => g.numRetired,
						cell: (g: Group) => g.numRetired,
					},
				]
			: []),
		{
			key: "hof",
			label: copy.players.shared.hallOfFame,
			sortValue: (g) => g.numHof,
			cell: (g) => g.numHof,
		},
		{
			key: "total",
			label: stat.title,
			tip: fill(copy.colleges.columns.totalTip, {
				desc: stat.desc ?? stat.title,
			}),
			sortValue: (g) => g.displayStat,
			cell: (g) => (
				<strong>{helpers.roundStat(g.displayStat, view.displayStat)}</strong>
			),
		},
		{
			key: "per",
			label: copy.colleges.columns.perPlayer,
			sortValue: (g) => perPlayer(g.displayStat, g.numPlayers),
			cell: (g) => perPlayer(g.displayStat, g.numPlayers).toFixed(1),
		},
		{
			key: "best",
			label: copy.colleges.columns.bestPlayer,
			align: "left",
			cell: (g) => <BestCell g={g} abbrevOf={abbrevOf} />,
		},
	];
};
