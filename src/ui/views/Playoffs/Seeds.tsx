import { EmptyState, Panel, Table, TeamLabel, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { markOf, rosterHref, sideNames } from "./bracket.tsx";
import {
	pathOf,
	type Outcome,
	type PathRow,
	type PlayoffsView,
	type SeedRow,
} from "./model.ts";

const seedColumns = (season: number): Column<SeedRow>[] => [
	{ key: "seed", label: copy.playoffs.seeds.seed, cell: (row) => row.seed },
	{
		key: "team",
		label: copy.playoffs.seeds.team,
		align: "left",
		fill: true,
		cell: (row) =>
			row.team.pendingPlayIn ? (
				copy.playoffs.playInWinner
			) : (
				<TeamLabel
					team={markOf(row.team)}
					name={row.team.region}
					href={rosterHref(row.team, season)}
				/>
			),
	},
	{
		key: "record",
		label: copy.playoffs.seeds.record,
		cell: (row) => row.record,
	},
	{
		key: "firstRound",
		label: copy.playoffs.seeds.firstRound,
		align: "left",
		cell: (row) => row.firstRound,
	},
];

export const SeedsPanel = ({
	view,
	rows,
	userTid,
}: {
	view: PlayoffsView;
	rows: SeedRow[];
	userTid: number;
}) => {
	const sides = sideNames(view);
	return (
		<Panel title={copy.playoffs.seeds.title} flush>
			<Table
				columns={seedColumns(view.season)}
				rows={rows}
				rowKey={(row) => row.key}
				isSubject={(row) => row.tid === userTid}
				groupOf={
					sides
						? (row) => ({
								key: String(row.cid),
								label: view.confNames[row.cid] ?? "",
							})
						: undefined
				}
			/>
		</Panel>
	);
};

const RESULT_TEXT: Record<"won" | "lost", string> = {
	won: copy.playoffs.path.won,
	lost: copy.playoffs.path.lost,
};

const resultText = (row: PathRow, result: Outcome) =>
	row.bye
		? copy.playoffs.bye
		: result
			? RESULT_TEXT[result]
			: copy.playoffs.path.upcoming;

const opponentText = (row: PathRow) =>
	row.opponent && !row.opponent.pendingPlayIn
		? fill(copy.playoffs.path.versus, {
				seed: row.opponent.seed,
				team: row.opponent.abbrev,
			})
		: row.opponent
			? copy.playoffs.playInWinner
			: undefined;

const pathColumns: Column<PathRow>[] = [
	{
		key: "round",
		label: copy.playoffs.path.round,
		align: "left",
		fill: true,
		cell: (row) => row.round,
	},
	{
		key: "opponent",
		label: copy.playoffs.path.opponent,
		align: "left",
		cell: (row) => opponentText(row) ?? copy.playoffs.path.noOpponent,
	},
	{
		key: "result",
		label: copy.playoffs.path.result,
		align: "left",
		cell: (row) => resultText(row, row.result),
	},
];

export const PathPanel = ({
	view,
	userTid,
}: {
	view: PlayoffsView;
	userTid: number;
}) => {
	const rows = pathOf(view, userTid);
	return (
		<Panel title={copy.playoffs.path.title}>
			{rows.length > 0 ? (
				<Table columns={pathColumns} rows={rows} rowKey={(row) => row.key} />
			) : (
				<EmptyState>{copy.playoffs.path.empty}</EmptyState>
			)}
		</Panel>
	);
};
