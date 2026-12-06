import { useDraggable } from "@dnd-kit/core";
import { useState } from "react";
import { countText } from "../../../common/countText.ts";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	AddMark,
	FilterBar,
	Button,
	CheckboxGroup,
	EmptyState,
	Panel,
	PanelFilters,
	PanelFoot,
	PlacedMark,
	RoomCell,
	RoomHead,
	RoomRow,
	SearchField,
	SelectionBar,
	Select,
	TableShell,
	usePages,
	VisuallyHidden,
	Text,
	type RoomColumn,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { PositionSelect } from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { ProspectCell, Role } from "./columns.tsx";
import { poolDragId } from "./model.ts";

const POOL = copy.draftBoard.pool;
const COLUMNS = copy.draftBoard.columns;
const PAGE_SIZE = 25;
const ALL_ROUNDS = "";
const UNRANKED = "unranked";

type Filters = { pos: string; round: string; query: string; unranked: boolean };

const matches = (
	p: BoardProspect,
	{ pos, round, query, unranked }: Filters,
	onBoard: Set<number>,
) =>
	(pos === ALL_POSITIONS || p.pos === pos) &&
	(round === ALL_ROUNDS || p.round === round) &&
	(!unranked || !onBoard.has(p.pid)) &&
	p.name.toLowerCase().includes(query.trim().toLowerCase());

const emptyText = (total: number, building: boolean) => {
	if (building) {
		return POOL.building;
	}
	return total === 0 ? POOL.emptyAll : POOL.emptyFiltered;
};

const PoolFilters = ({
	filters,
	setFilters,
	positions,
	rounds,
}: {
	filters: Filters;
	setFilters: (next: Filters) => void;
	positions: string[];
	rounds: string[];
}) => (
	<PanelFilters>
		<FilterBar
			search={
				<SearchField
					value={filters.query}
					onChange={(query) => setFilters({ ...filters, query })}
					label={POOL.search.label}
					placeholder={POOL.search.placeholder}
				/>
			}
		>
			<PositionSelect
				value={filters.pos}
				onChange={(pos) => setFilters({ ...filters, pos })}
				positions={positions}
			/>
			<Select
				aria-label={POOL.rounds.label}
				value={filters.round}
				onChange={(event) =>
					setFilters({ ...filters, round: event.target.value })
				}
			>
				<option value={ALL_ROUNDS}>{POOL.rounds.all}</option>
				{rounds.map((round) => (
					<option key={round} value={round}>
						{round}
					</option>
				))}
			</Select>
			<CheckboxGroup
				label={POOL.filterLabel}
				options={[{ id: UNRANKED, label: POOL.unrankedOnly }]}
				value={filters.unranked ? [UNRANKED] : []}
				onChange={(value) =>
					setFilters({ ...filters, unranked: value.includes(UNRANKED) })
				}
			/>
		</FilterBar>
	</PanelFilters>
);

type RowProps = {
	p: BoardProspect;
	onBoard: boolean;
	selected: boolean;
	potential: boolean;
	toggle: (pid: number) => void;
	add: (pid: number) => void;
};

const AddControl = ({
	p,
	onBoard,
	add,
}: Pick<RowProps, "p" | "onBoard" | "add">) =>
	onBoard ? (
		<PlacedMark label={fill(POOL.onBoard, { name: p.name })} />
	) : (
		<AddMark
			label={fill(POOL.add, { name: p.name })}
			onClick={() => add(p.pid)}
		/>
	);

// A row can be dragged onto a tier of the board. The pointer has to travel first, so the checkbox and the add button still take plain clicks
const PoolRow = ({
	p,
	onBoard,
	selected,
	potential,
	toggle,
	add,
}: RowProps) => {
	const drag = useDraggable({ id: poolDragId(p.pid), disabled: onBoard });
	return (
		<RoomRow
			ref={drag.setNodeRef}
			{...drag.listeners}
			placed={onBoard}
			grab={!onBoard}
			lifted={drag.isDragging}
		>
			<RoomCell kind="pick">
				<input
					type="checkbox"
					checked={selected || onBoard}
					disabled={onBoard}
					aria-label={fill(POOL.select, { name: p.name })}
					onChange={() => toggle(p.pid)}
				/>
			</RoomCell>
			<RoomCell>{p.publicRank}</RoomCell>
			<RoomCell align="left">
				<ProspectCell p={p} />
			</RoomCell>
			<RoomCell align="left">
				<Role
					pos={p.pos}
					range={p.ovr}
					unknownTip={copy.scouting.unknownAbilityTip}
				/>
			</RoomCell>
			{potential ? (
				<RoomCell align="left">
					<Role
						pos={p.pos}
						range={p.pot}
						unknownTip={copy.scouting.unknownPotentialTip}
					/>
				</RoomCell>
			) : null}
			<RoomCell>
				<AddControl p={p} onBoard={onBoard} add={add} />
			</RoomCell>
		</RoomRow>
	);
};

const headOf = (potential: boolean): RoomColumn[] => [
	{
		key: "pick",
		kind: "pick",
		label: <VisuallyHidden>{POOL.filterLabel}</VisuallyHidden>,
	},
	{ key: "rank", label: COLUMNS.rank.label, tip: COLUMNS.consensus.tip },
	{ key: "prospect", align: "left", label: COLUMNS.prospect.label },
	{ key: "role", align: "left", ...COLUMNS.role },
	...(potential
		? [{ key: "potential", align: "left" as const, ...COLUMNS.potential }]
		: []),
	{
		key: "actions",
		label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
	},
];

const useSelection = () => {
	const [selected, setSelected] = useState<number[]>([]);
	const toggle = (pid: number) =>
		setSelected((current) =>
			current.includes(pid)
				? current.filter((other) => other !== pid)
				: [...current, pid],
		);
	return { selected, toggle, clear: () => setSelected([]) };
};

// The whole class in the league's public order, with the players already on the board checked off
export const Pool = ({
	prospects,
	onBoard,
	positions,
	building,
	onAdd,
}: {
	prospects: BoardProspect[];
	onBoard: Set<number>;
	positions: string[];
	building: boolean;
	onAdd: (pids: number[]) => void;
}) => {
	const [filters, setFilters] = useState<Filters>({
		pos: ALL_POSITIONS,
		round: ALL_ROUNDS,
		query: "",
		unranked: false,
	});
	const selection = useSelection();
	const rows = prospects.filter((p) => matches(p, filters, onBoard));
	const { shown, pager } = usePages(rows, PAGE_SIZE, JSON.stringify(filters));
	const potential = prospects.some((p) => p.pot !== undefined);
	const rounds = [...new Set(prospects.map((p) => p.round))];
	return (
		<Panel
			title={POOL.title}
			sub={POOL.sub}
			meta={countText(rows.length, "prospect")}
			flush
		>
			<PoolFilters
				filters={filters}
				setFilters={setFilters}
				positions={positions}
				rounds={rounds}
			/>
			{selection.selected.length > 0 ? (
				<SelectionBar
					label={fill(POOL.selected, { count: selection.selected.length })}
				>
					<Button
						variant="primary"
						onClick={() => {
							onAdd(selection.selected);
							selection.clear();
						}}
					>
						{POOL.addSelected}
					</Button>
					<Button onClick={selection.clear}>{POOL.clearSelection}</Button>
				</SelectionBar>
			) : null}
			{rows.length === 0 ? (
				<EmptyState>{emptyText(prospects.length, building)}</EmptyState>
			) : (
				<TableShell>
					<RoomHead columns={headOf(potential)} />
					<tbody>
						{shown.map((p) => (
							<PoolRow
								key={p.pid}
								p={p}
								onBoard={onBoard.has(p.pid)}
								selected={selection.selected.includes(p.pid)}
								potential={potential}
								toggle={selection.toggle}
								add={(pid) => onAdd([pid])}
							/>
						))}
					</tbody>
				</TableShell>
			)}
			<PanelFoot>
				<Text tone="muted">{POOL.hint}</Text>
				{pager}
			</PanelFoot>
		</Panel>
	);
};
