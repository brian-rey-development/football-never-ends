import type { Column } from "@fne/ui";
import { PlayerCell } from "../../components/Cells.tsx";
import { JerseyNumber } from "../../components/JerseyNumber.tsx";
import { copy } from "../../copy.ts";
import type { RetiredRow } from "./model.ts";

const COLUMNS = copy.teamHistory.retiredJerseys.columns;

const nameOf = (row: RetiredRow) =>
	`${row.firstName ?? ""} ${row.lastName ?? ""}`.trim();

const PlayerOrNote = ({ row }: { row: RetiredRow }) =>
	row.pid === undefined ? (
		row.text
	) : (
		<PlayerCell
			pid={row.pid}
			name={nameOf(row)}
			sub={[row.pos]}
			detail={row.text || undefined}
		/>
	);

export const retiredColumns: Column<RetiredRow>[] = [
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
		fill: true,
		wrap: true,
		ascendingFirst: true,
		sortValue: (row) => row.lastName ?? row.text,
		cell: (row) => <PlayerOrNote row={row} />,
	},
	{
		key: "retired",
		label: COLUMNS.retired,
		ascendingFirst: true,
		sortValue: (row) => row.seasonRetired,
		cell: (row) => row.seasonRetired,
	},
];
