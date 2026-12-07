import type { ReactNode } from "react";
import {
	Button,
	ExplorerLayout,
	FilterBar,
	Panel,
	SearchField,
	Select,
	SheetHead,
	SideSheet,
	StatGrid,
	Table,
	Text,
	useColumnChoice,
	useColumnSort,
	usePages,
	useViewState,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { ROSTER, type RosterRow } from "./data.ts";

const TEXT = copy.designArchetypes.explorer;
const PAGE_SIZE = 25;
const ALL = "all";
const POSITIONS = [...new Set(ROSTER.map((row) => row.pos))].toSorted();

const money = (m: number) => fill(TEXT.money, { m: m.toFixed(1) });

const COLUMNS: Column<RosterRow>[] = [
	{
		key: "name",
		label: TEXT.player,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (r) => r.name,
		cell: (r) => r.name,
	},
	{
		key: "pos",
		label: TEXT.pos,
		align: "left",
		sortValue: (r) => r.pos,
		ascendingFirst: true,
		cell: (r) => <Text tone="muted">{r.pos}</Text>,
	},
	{
		key: "age",
		label: TEXT.age,
		sortValue: (r) => r.age,
		ascendingFirst: true,
		cell: (r) => r.age,
	},
	{
		key: "ovr",
		label: TEXT.ovr,
		tip: TEXT.ovrTip,
		sortValue: (r) => r.ovr,
		cell: (r) => r.ovr,
	},
	{
		key: "capHit",
		label: TEXT.capHit,
		tip: TEXT.capHitTip,
		sortValue: (r) => r.capHit,
		cell: (r) => money(r.capHit),
	},
	{
		key: "years",
		label: TEXT.years,
		tip: TEXT.yearsTip,
		sortValue: (r) => r.years,
		ascendingFirst: true,
		cell: (r) =>
			r.years === 1 ? <Text tone="worse">{r.years}</Text> : r.years,
	},
];

const useFilters = () => {
	const [query, setQuery] = useViewState("query", "");
	const [pos, setPos] = useViewState("pos", ALL);
	const rows = ROSTER.filter(
		(r) =>
			(pos === ALL || r.pos === pos) &&
			r.name.toLowerCase().includes(query.toLowerCase()),
	);
	return { query, setQuery, pos, setPos, rows };
};

const Filters = ({
	state,
	columns,
}: {
	state: ReturnType<typeof useFilters>;
	columns: ReactNode;
}) => (
	<FilterBar
		search={
			<SearchField
				value={state.query}
				onChange={state.setQuery}
				label={TEXT.find}
				placeholder={TEXT.find}
			/>
		}
	>
		<Select
			aria-label={TEXT.pos}
			value={state.pos}
			onChange={(e) => state.setPos(e.target.value)}
		>
			<option value={ALL}>{TEXT.allPositions}</option>
			{POSITIONS.map((pos) => (
				<option key={pos} value={pos}>
					{pos}
				</option>
			))}
		</Select>
		{columns}
	</FilterBar>
);

const QuickSheet = ({
	row,
	onClose,
}: {
	row: RosterRow;
	onClose: () => void;
}) => (
	<SideSheet
		open
		onClose={onClose}
		label={row.name}
		title={TEXT.sheetTitle}
		returnFocus={() =>
			document.querySelector<HTMLElement>(`tr[data-row="${row.pid}"]`)
		}
	>
		<SheetHead
			title={row.name}
			facts={[
				{ label: TEXT.pos, value: row.pos },
				{ label: TEXT.age, value: row.age },
			]}
		/>
		<StatGrid
			size="sm"
			columns={2}
			items={[
				{ label: TEXT.capHit, value: money(row.capHit) },
				{ label: TEXT.years, value: row.years },
			]}
		/>
	</SideSheet>
);

// Explorer: the roster as one dense table. Selecting rows with their checkboxes, opening a player in the sheet and running an action on a row are three different gestures
export const ExplorerExample = () => {
	const state = useFilters();
	const choice = useColumnChoice(COLUMNS, { name: "design-roster" });
	const { sort, rows } = useColumnSort(
		state.rows,
		choice.columns,
		{ key: "ovr", dir: "desc" },
		"roster",
	);
	const { shown, pager } = usePages(
		rows,
		PAGE_SIZE,
		`${state.query}|${state.pos}`,
		"roster",
	);
	const [checked, setChecked] = useViewState<number[]>("checked", []);
	const [open, setOpen] = useViewState<number | undefined>("open", undefined);
	const openRow = ROSTER.find((r) => r.pid === open);
	return (
		<ExplorerLayout
			header={{ title: TEXT.title, context: TEXT.context }}
			filters={<Filters state={state} columns={choice.control} />}
		>
			<Panel
				title={TEXT.panel}
				sub={fill(TEXT.count, { count: state.rows.length })}
				actions={
					<Button disabled={checked.length === 0} reason={TEXT.noneChecked}>
						{checked.length > 0
							? fill(TEXT.compareCount, { count: checked.length })
							: TEXT.compare}
					</Button>
				}
				flush
			>
				<Table
					columns={choice.columns}
					rows={shown}
					rowKey={(r) => r.pid}
					sort={sort}
					check={{
						isChecked: (r) => checked.includes(r.pid),
						onCheck: (r, on) =>
							setChecked((cur) =>
								on ? [...cur, r.pid] : cur.filter((pid) => pid !== r.pid),
							),
						allChecked:
							shown.length > 0 && shown.every((r) => checked.includes(r.pid)),
						onCheckAll: (on) => setChecked(on ? shown.map((r) => r.pid) : []),
						name: (r) => r.name,
					}}
					inspect={{
						isOpen: (r) => r.pid === open,
						onInspect: (r) => setOpen(r.pid),
						name: (r) => r.name,
					}}
					rowActions={(r) =>
						r.years === 1 ? (
							<Button variant="quiet">{TEXT.extend}</Button>
						) : null
					}
				/>
				{pager}
			</Panel>
			{openRow ? (
				<QuickSheet row={openRow} onClose={() => setOpen(undefined)} />
			) : null}
		</ExplorerLayout>
	);
};
