import { useState } from "react";
import {
	BarList,
	Button,
	FilterBar,
	Grid,
	GridColumn,
	Meter,
	PageHeader,
	PageTitleContext,
	Panel,
	SearchField,
	Select,
	Table,
	rangeText,
	useColumnSort,
	usePages,
	type Column,
	type DetailPair,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { money } from "../../components/domain/money.ts";
import { RangeTrack, roundRange } from "../../components/domain/RangeTrack.tsx";

const TEXT = copy.designScreen;
const ALL = "all";
const PAGE_SIZE = 50;
const PLAYER_COUNT = 64;
const RANGE_DOMAIN = [40, 100] as const;
const FIRST = ["C.", "K.", "L.", "S.", "M.", "T.", "J.", "A.", "D.", "R."];
const LAST = ["Ruiz", "Obi", "Moreau", "Park", "Hale", "Banks", "Ortiz"];
const POSITIONS = ["QB", "RB", "WR", "TE", "OT", "DE", "LB", "CB", "S"];

type Prospect = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	range: [number, number];
	asking: number;
};

// Stepping through the lists by coprime strides spreads names and positions without a random seed, so the screen looks the same on every load
const prospectAt = (i: number): Prospect => {
	const low = 48 + ((i * 11) % 30);
	return {
		pid: i,
		name: `${FIRST[i % FIRST.length]} ${LAST[(i * 3) % LAST.length]}`,
		pos: POSITIONS[(i * 4) % POSITIONS.length]!,
		age: 22 + ((i * 5) % 12),
		range: [low, low + 5 + (i % 6)],
		asking: 750 + ((i * 2731) % 18_000),
	};
};

const PROSPECTS = Array.from({ length: PLAYER_COUNT }, (_, i) => prospectAt(i));

const COLUMNS: Column<Prospect>[] = [
	{
		key: "name",
		...copy.terms.player,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (p) => p.name,
		cell: (p) => p.name,
	},
	{
		key: "pos",
		...copy.terms.pos,
		align: "left",
		ascendingFirst: true,
		sortValue: (p) => p.pos,
		cell: (p) => p.pos,
	},
	{
		key: "age",
		...copy.terms.age,
		sortValue: (p) => p.age,
		cell: (p) => p.age,
	},
	{
		key: "range",
		...copy.terms.abilityRange,
		align: "left",
		sortValue: (p) => p.range[0],
		cell: (p) => (
			<>
				<RangeTrack range={p.range} domain={RANGE_DOMAIN} />
				{rangeText(...roundRange(p.range))}
			</>
		),
	},
	{
		key: "asking",
		...copy.market.columns.asking,
		sortValue: (p) => p.asking,
		cell: (p) => money(p.asking),
	},
];

const FACTS: DetailPair[] = [
	{ label: copy.terms.capSpace.label, value: money(46_000) },
	{ label: copy.terms.payroll.label, value: money(212_400) },
	{ ...copy.terms.rosterNeeds, value: TEXT.needs },
];

const Header = () => (
	<PageHeader
		title={TEXT.title}
		meta={TEXT.meta}
		facts={FACTS}
		actions={
			<>
				<Select aria-label={copy.terms.season.label} defaultValue="2026">
					<option value="2026">{TEXT.season}</option>
				</Select>
				<Button>{TEXT.action}</Button>
			</>
		}
	/>
);

type Filters = { query: string; pos: string };

const matches = (p: Prospect, filters: Filters) =>
	(filters.pos === ALL || p.pos === filters.pos) &&
	p.name.toLowerCase().includes(filters.query.toLowerCase());

const useScreenState = () => {
	const [filters, setFilters] = useState<Filters>({ query: "", pos: ALL });
	const matching = PROSPECTS.filter((p) => matches(p, filters));
	const { sort, rows } = useColumnSort(matching, COLUMNS, {
		key: "asking",
		dir: "desc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE, JSON.stringify(filters));
	return { filters, setFilters, sort, count: matching.length, shown, pager };
};

type ScreenState = ReturnType<typeof useScreenState>;

const PositionFilter = ({ state }: { state: ScreenState }) => (
	<Select
		aria-label={copy.terms.position.label}
		value={state.filters.pos}
		onChange={(e) =>
			state.setFilters({ ...state.filters, pos: e.target.value })
		}
	>
		<option value={ALL}>{copy.market.positionFilter.all}</option>
		{POSITIONS.map((pos) => (
			<option key={pos} value={pos}>
				{pos}
			</option>
		))}
	</Select>
);

const Filters = ({ state }: { state: ScreenState }) => (
	<FilterBar
		search={
			<SearchField
				label={TEXT.search}
				placeholder={TEXT.search}
				value={state.filters.query}
				onChange={(query) => state.setFilters({ ...state.filters, query })}
			/>
		}
	>
		<PositionFilter state={state} />
	</FilterBar>
);

const ListPanel = ({ state }: { state: ScreenState }) => (
	<Panel
		title={TEXT.list.title}
		meta={fill(TEXT.list.meta, { shown: state.count, total: PLAYER_COUNT })}
		flush
	>
		<Filters state={state} />
		<Table
			columns={COLUMNS}
			rows={state.shown}
			rowKey={(p) => p.pid}
			sort={state.sort}
			empty={TEXT.list.empty}
		/>
		{state.pager}
	</Panel>
);

const countAt = (pos: string) => PROSPECTS.filter((p) => p.pos === pos).length;

const DEPTH_DOMAIN = [0, Math.max(...POSITIONS.map(countAt))] as const;

const SidePanel = () => (
	<Panel title={TEXT.side.title} meta={TEXT.side.meta}>
		<BarList
			label={TEXT.side.title}
			rows={POSITIONS.map((pos) => ({
				key: pos,
				label: pos,
				bar: <Meter value={countAt(pos)} domain={DEPTH_DOMAIN} />,
				value: countAt(pos),
			}))}
		/>
	</Panel>
);

// The one way to build a screen, as ARCHITECTURE.md describes it under Screens, with fixture data. Its header stays out of the browser tab, which belongs to the catalog
export const Screen = () => {
	const state = useScreenState();
	return (
		<PageTitleContext value={undefined}>
			<Header />
			<Grid>
				<GridColumn span={9}>
					<ListPanel state={state} />
				</GridColumn>
				<GridColumn span={3}>
					<SidePanel />
				</GridColumn>
			</Grid>
		</PageTitleContext>
	);
};
