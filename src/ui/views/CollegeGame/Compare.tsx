import { Key, KeyItem, SplitBar, Table, TeamLabel, type Column } from "@fne/ui";
import { copy } from "../../copy.ts";
import { markOf } from "../College/model.ts";
import type { Game, StatRow } from "./model.ts";

const B = copy.college.box.compare;

const labelOf = (team: Game["away"]) => (
	<TeamLabel team={markOf(team.abbrev)} name={team.name} />
);

const columnsOf = (game: Game): Column<StatRow>[] => [
	{
		key: "stat",
		label: B.stat,
		align: "left",
		fill: true,
		cell: (row) => row.label,
	},
	{
		key: "away",
		label: labelOf(game.away),
		cell: (row) => row.away.text,
	},
	{
		key: "share",
		label: B.share,
		tip: B.shareTip,
		align: "left",
		cell: (row) => (
			<SplitBar
				segments={[
					{ value: row.away.value, label: game.away.name, tone: "grey" },
					{ value: row.home.value, label: game.home.name, tone: "accent" },
				]}
			/>
		),
	},
	{
		key: "home",
		label: labelOf(game.home),
		align: "left",
		cell: (row) => row.home.text,
	},
];

// Both teams on one line with the stat named first, each figure beside the bar that splits the two. The away side is grey and the home side wears the page accent
export const CompareTable = ({
	game,
	rows,
}: {
	game: Game;
	rows: StatRow[];
}) => (
	<Table
		dense
		columns={columnsOf(game)}
		rows={rows}
		rowKey={(row) => row.key}
	/>
);

// Names which side each bar color is, since the bars carry no other label
export const CompareKey = ({ game }: { game: Game }) => (
	<Key>
		<KeyItem kind="square" color="var(--mark-grey)">
			{game.away.name}
		</KeyItem>
		<KeyItem kind="square" color="var(--accent)">
			{game.home.name}
		</KeyItem>
	</Key>
);
