import type { FootballRoster, RosterPlayer, RosterSlot } from "@fne/football";
import { Panel, Table, useColumnSort } from "@fne/ui";
import { pickColumns, statColumn, type RosterColumn } from "./columns.tsx";
import { filterRows, groupLabel } from "./model.ts";
import type { RosterState } from "./useRosterState.ts";

const LEADING = ["player", "age", "gp", "gs"];
const SORT = { key: "av", dir: "desc" } as const;

const columnsFor = (
	pos: string,
	roster: FootballRoster,
	catalog: RosterColumn[],
) => [
	...pickColumns(catalog, LEADING),
	...(roster.statColumns[pos] ?? []).map(statColumn),
	...pickColumns(catalog, ["av"]),
];

type PanelProps = {
	slot: RosterSlot;
	players: RosterPlayer[];
	roster: FootballRoster;
	catalog: RosterColumn[];
	state: RosterState;
};

const PositionPanel = ({
	slot,
	players,
	roster,
	catalog,
	state,
}: PanelProps) => {
	const columns = columnsFor(slot.pos, roster, catalog);
	const { sort, rows } = useColumnSort(
		players,
		columns,
		SORT,
		`roster:performance:${slot.pos}`,
	);
	return (
		<Panel title={groupLabel(slot.pos)} sub={`${players.length}`} flush>
			<Table
				columns={columns}
				rows={rows}
				rowKey={(p) => p.pid}
				sort={sort}
				inspect={{
					isOpen: (p) => p.pid === state.open,
					onInspect: (p) => state.setOpen(p.pid),
					name: (p) => p.name,
				}}
			/>
		</Panel>
	);
};

// Each position is judged by its own numbers, so every group gets a table with the stats that matter for it instead of one mixed column
export const PositionTables = ({
	roster,
	catalog,
	state,
}: {
	roster: FootballRoster;
	catalog: RosterColumn[];
	state: RosterState;
}) => {
	const filtered = filterRows(roster.players, { ...state.filters, query: "" });
	return roster.slots
		.map((slot) => ({
			slot,
			players: filtered.filter((p) => p.pos === slot.pos),
		}))
		.filter(({ players }) => players.length > 0)
		.map(({ slot, players }) => (
			<PositionPanel
				key={slot.pos}
				slot={slot}
				players={players}
				roster={roster}
				catalog={catalog}
				state={state}
			/>
		));
};
