import type { FootballRoster, RosterPlayer } from "@fne/football";
import { Table, Panel } from "@fne/ui";
import { pickColumns, statColumn, type RosterColumn } from "./columns.tsx";
import { groupLabel } from "./model.ts";
import type { WorkspaceState } from "./Workspace.tsx";

const LEADING = ["player", "age", "gp", "gs"];

const columnsFor = (
	pos: string,
	roster: FootballRoster,
	catalog: RosterColumn[],
) => [
	...pickColumns(catalog, LEADING),
	...(roster.statColumns[pos] ?? []).map(statColumn),
	...pickColumns(catalog, ["av"]),
];

// Each position is judged by its own numbers, so every group gets a table with the stats that matter for it instead of one mixed column
export const PositionTables = ({
	roster,
	rows,
	catalog,
	state,
}: {
	roster: FootballRoster;
	rows: RosterPlayer[];
	catalog: RosterColumn[];
	state: WorkspaceState;
}) =>
	roster.slots
		.map((slot) => ({ slot, players: rows.filter((p) => p.pos === slot.pos) }))
		.filter(({ players }) => players.length > 0)
		.map(({ slot, players }) => (
			<Panel
				key={slot.pos}
				title={groupLabel(slot.pos)}
				meta={`${players.length}`}
				flush
			>
				<Table
					columns={columnsFor(slot.pos, roster, catalog)}
					rows={players}
					rowKey={(p) => p.pid}
					sort={{ ...state.sort, onSort: state.onSort }}
					selection={{
						isSelected: (p) => p.pid === state.selected,
						onSelect: (p) => state.onSelect(p.pid),
					}}
				/>
			</Panel>
		));
