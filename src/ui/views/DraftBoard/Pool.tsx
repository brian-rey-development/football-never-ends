import { useDraggable } from "@dnd-kit/core";
import { useState } from "react";
import { countText } from "../../../common/countText.ts";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	AddMark,
	Button,
	EmptyState,
	FilterBar,
	PlacedMark,
	RoomCell,
	RoomHead,
	RoomRow,
	SearchField,
	Select,
	SelectionBar,
	Stack,
	TableShell,
	VisuallyHidden,
	WorkspacePane,
	usePages,
	useViewState,
	type RoomColumn,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { PositionSelect } from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { ProspectCell, Role } from "./columns.tsx";
import { poolDragId } from "./model.ts";
import { inspectOf, type Room } from "./useRoom.ts";

const POOL = copy.draftBoard.pool;
const COLUMNS = copy.draftBoard.columns;
const PAGE_SIZE = 25;
const ALL_ROUNDS = "";
const STATUSES = ["all", "off", "on"] as const;
type Status = (typeof STATUSES)[number];

type Filters = { pos: string; round: string; query: string; status: Status };

const INITIAL: Filters = {
	pos: ALL_POSITIONS,
	round: ALL_ROUNDS,
	query: "",
	status: "all",
};

const statusMatches = (status: Status, onBoard: boolean) =>
	status === "all" || (status === "on") === onBoard;

const matches = (p: BoardProspect, f: Filters, onBoard: Set<number>) =>
	(f.pos === ALL_POSITIONS || p.pos === f.pos) &&
	(f.round === ALL_ROUNDS || p.round === f.round) &&
	statusMatches(f.status, onBoard.has(p.pid)) &&
	p.name.toLowerCase().includes(f.query.trim().toLowerCase());

const statusOf = (value: string): Status =>
	STATUSES.find((status) => status === value) ?? "all";

type FilterProps = {
	filters: Filters;
	set: (next: Filters) => void;
	positions: string[];
	rounds: string[];
};

const RoundSelect = ({ filters, set, rounds }: FilterProps) => (
	<Select
		aria-label={POOL.rounds.label}
		value={filters.round}
		onChange={(e) => set({ ...filters, round: e.target.value })}
	>
		<option value={ALL_ROUNDS}>{POOL.rounds.all}</option>
		{rounds.map((round) => (
			<option key={round} value={round}>
				{round}
			</option>
		))}
	</Select>
);

const StatusSelect = ({ filters, set }: FilterProps) => (
	<Select
		aria-label={POOL.status.label}
		value={filters.status}
		onChange={(e) => set({ ...filters, status: statusOf(e.target.value) })}
	>
		{STATUSES.map((status) => (
			<option key={status} value={status}>
				{POOL.status[status]}
			</option>
		))}
	</Select>
);

const PoolFilters = (props: FilterProps) => (
	<FilterBar
		search={
			<SearchField
				value={props.filters.query}
				onChange={(query) => props.set({ ...props.filters, query })}
				label={POOL.search.label}
				placeholder={POOL.search.placeholder}
			/>
		}
	>
		<PositionSelect
			value={props.filters.pos}
			onChange={(pos) => props.set({ ...props.filters, pos })}
			positions={props.positions}
		/>
		<StatusSelect {...props} />
		<RoundSelect {...props} />
	</FilterBar>
);

type RowProps = {
	p: BoardProspect;
	room: Room;
	onBoard: boolean;
	checked: boolean;
	potential: boolean;
	toggle: (pid: number) => void;
};

const AddControl = ({ p, room, onBoard }: RowProps) =>
	onBoard ? (
		<PlacedMark label={fill(POOL.onBoard, { name: p.name })} />
	) : (
		<AddMark
			label={fill(POOL.add, { name: p.name })}
			onClick={() => void room.actions.add([p.pid])}
		/>
	);

// The pointer drags a row onto a tier after it has moved a little, so a click still opens the prospect. The keyboard opens him instead, and adds him with the add button
const pointerOnly = (listeners: ReturnType<typeof useDraggable>["listeners"]) =>
	Object.fromEntries(
		Object.entries(listeners ?? {}).filter(([name]) => name !== "onKeyDown"),
	);

const PoolRow = (props: RowProps) => {
	const { p, room, onBoard, checked, potential, toggle } = props;
	const drag = useDraggable({ id: poolDragId(p.pid), disabled: onBoard });
	return (
		<RoomRow
			ref={drag.setNodeRef}
			{...pointerOnly(drag.listeners)}
			placed={onBoard}
			grab={!onBoard}
			lifted={drag.isDragging}
			inspect={inspectOf(room, p.pid)}
		>
			<RoomCell kind="pick">
				<input
					type="checkbox"
					checked={checked || onBoard}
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
				<AddControl {...props} />
			</RoomCell>
		</RoomRow>
	);
};

const headOf = (potential: boolean): RoomColumn[] => [
	{
		key: "pick",
		kind: "pick",
		label: <VisuallyHidden>{POOL.selectColumn}</VisuallyHidden>,
	},
	{ key: "rank", ...COLUMNS.poolRank },
	{ key: "prospect", align: "left", label: COLUMNS.prospect.label },
	{ key: "role", align: "left", ...COLUMNS.role },
	...(potential
		? [{ key: "potential", align: "left" as const, ...COLUMNS.potential }]
		: []),
	{ key: "board", ...COLUMNS.board },
];

const useChecked = () => {
	const [checked, setChecked] = useState<number[]>([]);
	const toggle = (pid: number) =>
		setChecked((current) =>
			current.includes(pid)
				? current.filter((other) => other !== pid)
				: [...current, pid],
		);
	return { checked, toggle, clear: () => setChecked([]) };
};

const Checked = ({
	picked,
	room,
}: {
	picked: ReturnType<typeof useChecked>;
	room: Room;
}) =>
	picked.checked.length > 0 ? (
		<SelectionBar label={fill(POOL.selected, { count: picked.checked.length })}>
			<Button
				variant="primary"
				onClick={() => {
					void room.actions.add(picked.checked);
					picked.clear();
				}}
			>
				{POOL.addSelected}
			</Button>
			<Button onClick={picked.clear}>{POOL.clearSelection}</Button>
		</SelectionBar>
	) : null;

const emptyText = (room: Room, total: number) => {
	if (room.view.building) {
		return POOL.building;
	}
	return total === 0 ? POOL.emptyAll : POOL.emptyFiltered;
};

// The class still on the board in the league's public order, the board's prospects checked off, each one added with a click
export const PoolPane = ({ room }: { room: Room }) => {
	const [filters, setFilters] = useViewState<Filters>("pool:filters", INITIAL);
	const picked = useChecked();
	const onBoard = new Set(room.state.entries.map((e) => e.pid));
	const all = [...room.prospects.values()]
		.filter((p) => p.drafted === undefined)
		.toSorted((a, b) => a.publicRank - b.publicRank);
	const rows = all.filter((p) => matches(p, filters, onBoard));
	const { shown, pager } = usePages(
		rows,
		PAGE_SIZE,
		JSON.stringify(filters),
		"pool",
	);
	const potential = all.some((p) => p.pot !== undefined);
	return (
		<WorkspacePane
			title={POOL.title}
			sub={countText(rows.length, POOL.prospect)}
			toolbar={
				<Stack gap="sm">
					<PoolFilters
						filters={filters}
						set={setFilters}
						positions={room.view.positions}
						rounds={[...new Set(all.map((p) => p.round))]}
					/>
					<Checked picked={picked} room={room} />
				</Stack>
			}
			footer={pager}
		>
			{rows.length === 0 ? (
				<EmptyState>{emptyText(room, all.length)}</EmptyState>
			) : (
				<TableShell>
					<RoomHead columns={headOf(potential)} />
					<tbody>
						{shown.map((p) => (
							<PoolRow
								key={p.pid}
								p={p}
								room={room}
								onBoard={onBoard.has(p.pid)}
								checked={picked.checked.includes(p.pid)}
								potential={potential}
								toggle={picked.toggle}
							/>
						))}
					</tbody>
				</TableShell>
			)}
		</WorkspacePane>
	);
};
