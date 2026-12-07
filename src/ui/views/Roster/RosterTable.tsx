import { copy, fill } from "../../copy.ts";
import type { FootballRoster, RosterPlayer } from "@fne/football";
import {
	FilterBar,
	Menu,
	Panel,
	SearchField,
	Segmented,
	Select,
	Table,
	useColumnChoice,
	useColumnSort,
	usePages,
	type MenuItem,
	type RowGroup,
} from "@fne/ui";
import { EMPTY } from "../../components/domain/empty.ts";
import type { RosterColumn } from "./columns.tsx";
import {
	ALL_POSITIONS,
	filterRows,
	groupLabel,
	inPositionOrder,
} from "./model.ts";
import type { Layout, RosterState } from "./useRosterState.ts";

const PAGE_SIZE = 25;

const LAYOUTS: { id: Layout; label: string }[] = [
	{ id: "list", label: copy.roster.layouts.list },
	{ id: "grouped", label: copy.roster.layouts.grouped },
];

export const RosterFilters = ({
	roster,
	state,
}: {
	roster: FootballRoster;
	state: RosterState;
}) => (
	<FilterBar>
		<Select
			aria-label={copy.terms.position.label}
			value={state.filters.pos}
			onChange={(e) => state.setPos(e.target.value)}
		>
			<option value={ALL_POSITIONS}>{copy.players.shared.allPositions}</option>
			{roster.slots.map((slot) => (
				<option key={slot.pos} value={slot.pos}>
					{fill(copy.roster.positionOption, {
						group: groupLabel(slot.pos),
						count: slot.count,
						target: slot.target,
					})}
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

const groupOf = (p: RosterPlayer): RowGroup => ({
	key: p.pos,
	label: groupLabel(p.pos),
});

const SORT_AFTER_OVERALL = { key: "ovr", dir: "desc" } as const;
const SORT_AFTER_STATUS = { key: "status", dir: "desc" } as const;

type Props = {
	roster: FootballRoster;
	state: RosterState;
	columns: RosterColumn[];
	hidden?: string[];
	actions: (p: RosterPlayer) => MenuItem[];
};

// The roster as one table. The search and the columns sit in the panel's header, inspecting a row opens the player in the sheet, and the row's menu holds the actions that change the roster
export const RosterTable = ({
	roster,
	state,
	columns,
	hidden,
	actions,
}: Props) => {
	const choice = useColumnChoice(columns, {
		name: `roster-${state.tab}`,
		hidden,
	});
	const filtered = filterRows(roster.players, state.filters);
	const { sort, rows } = useColumnSort(
		filtered,
		choice.columns,
		state.tab === "health" ? SORT_AFTER_STATUS : SORT_AFTER_OVERALL,
		`roster:${state.tab}`,
	);
	const ordered = state.layout === "grouped" ? inPositionOrder(rows) : rows;
	const { shown, pager } = usePages(
		ordered,
		PAGE_SIZE,
		`${state.filters.query}|${state.filters.pos}|${state.layout}`,
		`roster:${state.tab}`,
		copy.terms.players.label.toLowerCase(),
	);
	const isFiltered = filtered.length < roster.players.length;
	return (
		<Panel
			title={copy.roster.panel}
			sub={fill(isFiltered ? copy.roster.countFiltered : copy.roster.count, {
				shown: filtered.length,
				total: roster.players.length,
			})}
			actions={
				<>
					<SearchField
						label={copy.roster.search}
						placeholder={copy.roster.search}
						value={state.filters.query}
						onChange={state.setQuery}
					/>
					{choice.control}
				</>
			}
			flush
		>
			<Table
				columns={choice.columns}
				rows={shown}
				rowKey={(p) => p.pid}
				sort={sort}
				groupOf={state.layout === "grouped" ? groupOf : undefined}
				inspect={{
					isOpen: (p) => p.pid === state.open,
					onInspect: (p) => state.setOpen(p.pid),
					name: (p) => p.name,
				}}
				rowActions={(p) => (
					<Menu
						label={fill(copy.players.shared.actionsFor, { name: p.name })}
						items={actions(p)}
					/>
				)}
				empty={isFiltered ? EMPTY.filtered("players") : EMPTY.players}
			/>
			{pager}
		</Panel>
	);
};
