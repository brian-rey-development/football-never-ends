import { copy, fill } from "../../copy.ts";
import type { ReactNode } from "react";
import type { FootballRoster, RosterPlayer } from "@fne/football";
import {
	Table,
	FilterBar,
	Panel,
	SearchField,
	Segmented,
	Select,
	type RowGroup,
	type Span,
} from "@fne/ui";
import type { RosterColumn } from "./columns.tsx";
import {
	ALL_POSITIONS,
	groupLabel,
	type Filters,
	type SortState,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

export type Layout = "grouped" | "list";

const LAYOUTS: { id: Layout; label: string }[] = [
	{ id: "grouped", label: copy.roster.layouts.grouped },
	{ id: "list", label: copy.roster.layouts.list },
];

const groupOf = (p: RosterPlayer): RowGroup => ({
	key: p.pos,
	label: groupLabel(p.pos),
});

export type WorkspaceState = {
	filters: Filters;
	setFilters: (filters: Filters) => void;
	layout: Layout;
	setLayout: (layout: Layout) => void;
	sort: SortState;
	onSort: (key: string) => void;
	selected: number | undefined;
	onSelect: (pid: number) => void;
	clearSelection: () => void;
};

const Toolbar = ({
	roster,
	state,
}: {
	roster: FootballRoster;
	state: WorkspaceState;
}) => (
	<FilterBar
		search={
			<SearchField
				label={copy.roster.search}
				placeholder={copy.roster.search}
				value={state.filters.query}
				onChange={(query) => state.setFilters({ ...state.filters, query })}
			/>
		}
	>
		<Select
			aria-label={copy.terms.position.label}
			value={state.filters.pos}
			onChange={(e) =>
				state.setFilters({ ...state.filters, pos: e.target.value })
			}
		>
			<option value={ALL_POSITIONS}>{copy.players.shared.allPositions}</option>
			{roster.slots.map((slot) => (
				<option key={slot.pos} value={slot.pos}>
					{groupLabel(slot.pos)}
				</option>
			))}
		</Select>
		<Segmented
			label={copy.roster.tableLayout}
			items={LAYOUTS}
			value={state.layout}
			onChange={state.setLayout}
		/>
	</FilterBar>
);

// The working surface of the roster: one filter row, then the table. Selecting a row opens the player sheet
export const Workspace = ({
	roster,
	rows,
	columns,
	state,
	extra,
	span,
}: {
	roster: FootballRoster;
	rows: RosterPlayer[];
	columns: RosterColumn[];
	state: WorkspaceState;
	extra?: ReactNode;
	span: Span;
}) => (
	<Panel
		title={copy.terms.players.label}
		meta={fill(copy.roster.workspace.playersCount, {
			shown: rows.length,
			total: roster.players.length,
		})}
		span={span}
		flush
	>
		<Toolbar roster={roster} state={state} />
		{extra}
		<Table
			columns={columns}
			rows={rows}
			rowKey={(p) => p.pid}
			groupOf={state.layout === "grouped" ? groupOf : undefined}
			sort={{ ...state.sort, onSort: state.onSort }}
			selection={{
				isSelected: (p) => p.pid === state.selected,
				onSelect: (p) => state.onSelect(p.pid),
			}}
			empty={EMPTY.filtered("players")}
		/>
	</Panel>
);
