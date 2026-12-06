import { useState } from "react";
import {
	AddMark,
	Button,
	BarList,
	Meter,
	Cluster,
	FilterBar,
	PlacedMark,
	RankShift,
	SearchField,
	Select,
	Table,
	Tabs,
	TeamMark,
	Text,
	WorkspaceLayout,
	WorkspacePane,
	usePages,
	useViewState,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { BOARD, PACKERS, PICKS, POOL, type Prospect } from "./data.ts";
import { ProspectSheet } from "./ProspectSheet.tsx";

const TEXT = copy.designArchetypes.workspace;
const PAGE_SIZE = 25;
const ALL = "all";
const COVERAGE_POSITIONS = ["RB", "OL", "LB", "WR", "CB"];

const byId = new Map(POOL.map((p) => [p.pid, p]));
const boardRows = BOARD.flatMap((tier) =>
	tier.pids.map((pid) => ({ tier: tier.id, prospect: byId.get(pid)! })),
);
type BoardRow = (typeof boardRows)[number];
const onBoard = new Set(boardRows.map((row) => row.prospect.pid));

const subLine = (p: Prospect) => (
	<>
		{p.name}
		<Text tone="sub" as="span">
			{fill(TEXT.posSchool, { pos: p.pos, school: p.school })}
		</Text>
	</>
);

const boardColumns: Column<BoardRow>[] = [
	{
		key: "rk",
		label: TEXT.rank,
		align: "left",
		cell: (row) => boardRows.indexOf(row) + 1,
	},
	{
		key: "name",
		label: TEXT.prospect,
		align: "left",
		fill: true,
		cell: (row) => subLine(row.prospect),
	},
	{
		key: "cons",
		label: TEXT.consensus,
		tip: TEXT.consensusTip,
		cell: (row) => row.prospect.consensus,
	},
	{
		key: "diff",
		label: TEXT.diff,
		tip: TEXT.diffTip,
		cell: (row) => (
			<RankShift
				rank={null}
				shift={row.prospect.consensus - (boardRows.indexOf(row) + 1)}
			/>
		),
	},
];

const tierLabel = (tier: number) => {
	const count = BOARD.find((t) => t.id === tier)?.pids.length ?? 0;
	return (
		<Cluster spread>
			<span>{fill(TEXT.tier, { n: tier })}</span>
			<Text tone="muted">{fill(TEXT.tierCount, { count })}</Text>
		</Cluster>
	);
};

const COVERAGE_MAX = 3;

// Board coverage, as the user's concept asks: one bar per position with its count, positions not covered yet included at 0, so a gap shows before the pick is on the clock
const Coverage = () => (
	<BarList
		label={TEXT.coverage}
		head={{ label: TEXT.coverage, bar: null, value: TEXT.coverageCount }}
		rows={COVERAGE_POSITIONS.map((pos) => {
			const count = boardRows.filter((row) => row.prospect.pos === pos).length;
			return {
				key: pos,
				label: pos,
				bar: <Meter value={count} domain={[0, COVERAGE_MAX]} tone="accent" />,
				value: count > 0 ? count : <Text tone="worse">{count}</Text>,
			};
		})}
	/>
);

const BoardPane = ({
	open,
	onOpen,
}: {
	open?: number;
	onOpen: (pid: number) => void;
}) => (
	<WorkspacePane
		title={TEXT.board}
		sub={fill(TEXT.boardCount, { count: boardRows.length })}
		footer={<Coverage />}
	>
		<Table
			columns={boardColumns}
			rows={boardRows}
			rowKey={(row) => row.prospect.pid}
			groupOf={(row) => ({ key: String(row.tier), label: tierLabel(row.tier) })}
			inspect={{
				isOpen: (row) => row.prospect.pid === open,
				onInspect: (row) => onOpen(row.prospect.pid),
				name: (row) => row.prospect.name,
			}}
			dense
		/>
	</WorkspacePane>
);

const poolColumns: Column<Prospect>[] = [
	{ key: "rk", label: TEXT.rank, align: "left", cell: (p) => p.consensus },
	{
		key: "name",
		label: TEXT.prospect,
		align: "left",
		fill: true,
		cell: subLine,
	},
];

const boardColumn: Column<Prospect> = {
	key: "board",
	label: TEXT.onBoard,
	cell: (p) =>
		onBoard.has(p.pid) ? (
			<PlacedMark label={TEXT.placed} />
		) : (
			<AddMark
				label={fill(TEXT.add, { name: p.name })}
				onClick={() => undefined}
			/>
		),
};

const PoolFilters = ({ state }: { state: ReturnType<typeof usePoolState> }) => (
	<FilterBar
		search={
			<SearchField
				value={state.query}
				onChange={state.setQuery}
				label={TEXT.search}
				placeholder={TEXT.search}
			/>
		}
	>
		<Select
			aria-label={TEXT.position}
			value={state.pos}
			onChange={(e) => state.setPos(e.target.value)}
		>
			<option value={ALL}>{TEXT.allPositions}</option>
			{["QB", "RB", "WR", "TE", "OL", "DL", "EDGE", "LB", "CB", "S"].map(
				(pos) => (
					<option key={pos} value={pos}>
						{pos}
					</option>
				),
			)}
		</Select>
	</FilterBar>
);

const usePoolState = () => {
	const [query, setQuery] = useViewState("pool:query", "");
	const [pos, setPos] = useViewState("pool:pos", ALL);
	const rows = POOL.filter(
		(p) =>
			(pos === ALL || p.pos === pos) &&
			p.name.toLowerCase().includes(query.toLowerCase()),
	);
	return { query, setQuery, pos, setPos, rows };
};

const PoolPane = ({
	open,
	onOpen,
}: {
	open?: number;
	onOpen: (pid: number) => void;
}) => {
	const state = usePoolState();
	const { shown, pager } = usePages(
		state.rows,
		PAGE_SIZE,
		`${state.query}|${state.pos}`,
		"pool",
	);
	return (
		<WorkspacePane
			title={TEXT.pool}
			sub={fill(TEXT.poolCount, { count: POOL.length })}
			toolbar={<PoolFilters state={state} />}
			footer={pager}
		>
			<Table
				columns={poolColumns}
				rows={shown}
				rowKey={(p) => p.pid}
				rowActions={boardColumn.cell}
				inspect={{
					isOpen: (p) => p.pid === open,
					onInspect: (p) => onOpen(p.pid),
					name: (p) => p.name,
				}}
				dense
			/>
		</WorkspacePane>
	);
};

const CapitalStrip = () => (
	<Cluster gap="lg">
		<strong>{TEXT.capital}</strong>
		{PICKS.map((pick) => (
			<span key={pick.round}>
				<Text tone="muted">{fill(TEXT.round, { round: pick.round })}</Text>{" "}
				<strong>{pick.pick}</strong>
			</span>
		))}
	</Cluster>
);

const TABS = [
	{ id: "prospects", label: TEXT.tabs.prospects },
	{ id: "board", label: TEXT.tabs.board },
	{ id: "picks", label: TEXT.tabs.picks },
	{ id: "order", label: TEXT.tabs.order },
	{ id: "history", label: TEXT.tabs.history },
] as const;

type TabId = (typeof TABS)[number]["id"];

// The draft room of the user's concept: the board is the wider pane, the pool beside it, each scrolling on its own, and a prospect opens in the side sheet without closing either
export const WorkspaceExample = () => {
	const [open, setOpen] = useViewState<number | undefined>("open", undefined);
	const [tab, setTab] = useState<TabId>("board");
	const prospect = open === undefined ? undefined : byId.get(open);
	return (
		<>
			<WorkspaceLayout
				header={{
					title: TEXT.title,
					context: TEXT.context,
					media: <TeamMark team={PACKERS} size="lg" />,
					actions: <Button variant="quiet">{TEXT.mock}</Button>,
					tabs: (
						<Tabs
							label={TEXT.title}
							items={[...TABS]}
							value={tab}
							onChange={setTab}
						/>
					),
				}}
				strip={<CapitalStrip />}
				primary={<BoardPane open={open} onOpen={setOpen} />}
				secondary={<PoolPane open={open} onOpen={setOpen} />}
			/>
			{prospect ? (
				<ProspectSheet
					prospect={prospect}
					rank={
						boardRows.findIndex((row) => row.prospect.pid === prospect.pid) + 1
					}
					onClose={() => setOpen(undefined)}
				/>
			) : null}
		</>
	);
};
