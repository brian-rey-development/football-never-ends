import { useDraggable } from "@dnd-kit/core";
import clsx from "clsx";
import { useState } from "react";
import { countText } from "../../../common/countText.ts";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	FilterBar,
	Button,
	CheckboxGroup,
	EmptyState,
	Icon,
	Panel,
	SearchField,
	Select,
	TableShell,
	Tip,
	usePages,
	VisuallyHidden,
	Text,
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
	<div className="dr-filters">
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
	</div>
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
		<span className="dr-on">
			<Icon name="check" label={fill(POOL.onBoard, { name: p.name })} />
		</span>
	) : (
		<button
			type="button"
			className="dr-add"
			aria-label={fill(POOL.add, { name: p.name })}
			onClick={() => add(p.pid)}
		>
			<Icon name="plus" />
		</button>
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
		<tr
			ref={drag.setNodeRef}
			{...drag.listeners}
			className={clsx(
				onBoard && "dr-onboard",
				!onBoard && "dr-draggable",
				drag.isDragging && "dr-lifted",
			)}
		>
			<td className="dr-check">
				<input
					type="checkbox"
					checked={selected || onBoard}
					disabled={onBoard}
					aria-label={fill(POOL.select, { name: p.name })}
					onChange={() => toggle(p.pid)}
				/>
			</td>
			<td>{p.publicRank}</td>
			<td className="ds-left">
				<ProspectCell p={p} />
			</td>
			<td className="ds-left">
				<Role
					pos={p.pos}
					range={p.ovr}
					unknownTip={copy.scouting.unknownAbilityTip}
				/>
			</td>
			{potential ? (
				<td className="ds-left">
					<Role
						pos={p.pos}
						range={p.pot}
						unknownTip={copy.scouting.unknownPotentialTip}
					/>
				</td>
			) : null}
			<td>
				<AddControl p={p} onBoard={onBoard} add={add} />
			</td>
		</tr>
	);
};

const Head = ({ potential }: { potential: boolean }) => (
	<thead>
		<tr>
			<th className="dr-check">
				<VisuallyHidden>{POOL.filterLabel}</VisuallyHidden>
			</th>
			<th>
				<Tip tip={COLUMNS.consensus.tip}>{COLUMNS.rank.label}</Tip>
			</th>
			<th className="ds-left">{COLUMNS.prospect.label}</th>
			<th className="ds-left">
				<Tip tip={COLUMNS.role.tip}>{COLUMNS.role.label}</Tip>
			</th>
			{potential ? (
				<th className="ds-left">
					<Tip tip={COLUMNS.potential.tip}>{COLUMNS.potential.label}</Tip>
				</th>
			) : null}
			<th>
				<VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>
			</th>
		</tr>
	</thead>
);

const SelectionBar = ({
	count,
	onAdd,
	onClear,
}: {
	count: number;
	onAdd: () => void;
	onClear: () => void;
}) => (
	<div className="dr-selection">
		<span>{fill(POOL.selected, { count })}</span>
		<Button variant="primary" onClick={onAdd}>
			{POOL.addSelected}
		</Button>
		<Button onClick={onClear}>{POOL.clearSelection}</Button>
	</div>
);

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
			className="dr-panel"
		>
			<PoolFilters
				filters={filters}
				setFilters={setFilters}
				positions={positions}
				rounds={rounds}
			/>
			{selection.selected.length > 0 ? (
				<SelectionBar
					count={selection.selected.length}
					onAdd={() => {
						onAdd(selection.selected);
						selection.clear();
					}}
					onClear={selection.clear}
				/>
			) : null}
			{rows.length === 0 ? (
				<EmptyState>{emptyText(prospects.length, building)}</EmptyState>
			) : (
				<TableShell>
					<Head potential={potential} />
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
			<div className="dr-foot">
				<Text tone="muted">{POOL.hint}</Text>
				{pager}
			</div>
		</Panel>
	);
};
