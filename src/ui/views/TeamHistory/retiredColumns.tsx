import { Text, TextButton, VisuallyHidden, type Column } from "@fne/ui";
import { PlayerCell } from "../../components/Cells.tsx";
import { JerseyNumber } from "../../components/JerseyNumber.tsx";
import { copy } from "../../copy.ts";
import type { RetiredRow } from "./model.ts";

const COLUMNS = copy.teamHistory.retiredJerseys.columns;

export type RetiredActions = {
	edit: (row: RetiredRow) => void;
	remove: (row: RetiredRow) => void;
};

const nameOf = (row: RetiredRow) =>
	`${row.firstName ?? ""} ${row.lastName ?? ""}`.trim();

const PlayerOrNote = ({ row }: { row: RetiredRow }) =>
	row.pid === undefined ? (
		<Text tone="muted">{copy.teamHistory.retiredJerseys.noPlayer}</Text>
	) : (
		<PlayerCell pid={row.pid} name={nameOf(row)} sub={[row.pos]} />
	);

const actionsColumn = ({
	edit,
	remove,
}: RetiredActions): Column<RetiredRow> => ({
	key: "actions",
	label: <VisuallyHidden>{copy.teamHistory.actions}</VisuallyHidden>,
	cell: (row) => (
		<>
			<TextButton onClick={() => edit(row)}>
				{copy.teamHistory.retiredJerseys.editRow}
			</TextButton>{" "}
			<TextButton onClick={() => remove(row)}>
				{copy.teamHistory.retiredJerseys.deleteRow}
			</TextButton>
		</>
	),
});

export const retiredColumns = (
	actions: RetiredActions | undefined,
): Column<RetiredRow>[] => [
	{
		key: "number",
		label: COLUMNS.number,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => Number.parseInt(row.number),
		cell: (row) => (
			<JerseyNumber
				number={row.number}
				start={row.seasonRetired}
				end={row.seasonRetired}
				t={row.teamInfo}
			/>
		),
	},
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.lastName ?? "",
		cell: (row) => <PlayerOrNote row={row} />,
	},
	{
		key: "note",
		label: COLUMNS.note,
		align: "left",
		wrap: true,
		cell: (row) => row.text,
	},
	{
		key: "titles",
		label: copy.terms.titles.label,
		sortValue: (row) => row.numRings,
		cell: (row) => row.numRings || "",
	},
	{
		key: "retired",
		label: COLUMNS.retired,
		ascendingFirst: true,
		sortValue: (row) => row.seasonRetired,
		cell: (row) => row.seasonRetired,
	},
	{
		key: "last",
		label: copy.teamHistory.lastSeason,
		sortValue: (row) => row.lastSeasonWithTeam,
		cell: (row) =>
			Number.isFinite(row.lastSeasonWithTeam) ? row.lastSeasonWithTeam : "",
	},
	...(actions ? [actionsColumn(actions)] : []),
];
