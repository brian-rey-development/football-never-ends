import { navigateLeague } from "../../util/links.ts";
import type { ReactNode } from "react";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	Select,
	Table,
	useColumnSort,
	useViewState,
	type Column,
	type SortState,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { useLocal } from "../../util/local.ts";
import {
	fromColumn,
	keyPlayersColumn,
	pickColumn,
	playerColumns,
	teamColumns,
	type Ctx,
} from "./columns.tsx";
import {
	changeMax,
	factsOf,
	movingPlayers,
	movingTeams,
	type PreviewView,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

const goTo = (season: number) => navigateLeague(["season_preview", season]);

type ListId =
	| "contenders"
	| "topPlayers"
	| "topRookies"
	| "biggestChanges"
	| "development"
	| "onTheMove";

type ListProps<Row> = {
	id: ListId;
	columns: Column<Row>[];
	rows: Row[];
	rowKey: (row: Row) => number;
	isSubject: (row: Row) => boolean;
	initial: SortState;
	groupOf?: (row: Row) => { key: string; label: ReactNode };
};

// A list split into groups keeps the engine's order inside them, since a sort would scatter the groups
const ListTable = <Row,>({
	id,
	initial,
	groupOf,
	...table
}: ListProps<Row>) => {
	const { sort, rows } = useColumnSort(table.rows, table.columns, initial, id);
	return groupOf ? (
		<Table {...table} groupOf={groupOf} />
	) : (
		<Table {...table} rows={rows} sort={sort} />
	);
};

const byDirection = (row: { direction: string }) => ({
	key: row.direction,
	label: row.direction,
});

const useCtx = (view: PreviewView): Ctx => {
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	return {
		season: view.season,
		showRatings: !challengeNoRatings,
		hasHistory: view.teamsTop.some((t) => t.lastSeason !== undefined),
		starterOvrs: view.starterOvrs,
		userTid,
		changeMax: changeMax(view),
	};
};

const BY_RATING: SortState = { key: "ovr", dir: "desc" };
const BY_ABILITY: SortState = { key: "ability", dir: "desc" };

type Body = (view: PreviewView, ctx: Ctx) => ReactNode;

type ListDef = {
	id: ListId;
	count: (view: PreviewView) => number;
	body: Body;
};

const isUser = (ctx: Ctx) => (row: { tid: number }) => row.tid === ctx.userTid;

const LISTS: ListDef[] = [
	{
		id: "contenders",
		count: (view) => view.teamsTop.length,
		body: (view, ctx) => (
			<ListTable
				id="contenders"
				initial={BY_RATING}
				columns={[...teamColumns(ctx), keyPlayersColumn]}
				rows={view.teamsTop}
				rowKey={(t) => t.tid}
				isSubject={isUser(ctx)}
			/>
		),
	},
	{
		id: "topPlayers",
		count: (view) => view.playersTop.length,
		body: (view, ctx) => (
			<ListTable
				id="topPlayers"
				initial={BY_ABILITY}
				columns={playerColumns(ctx)}
				rows={view.playersTop}
				rowKey={(p) => p.pid}
				isSubject={isUser(ctx)}
			/>
		),
	},
	{
		id: "topRookies",
		count: (view) => view.playersTopRookies.length,
		body: (view, ctx) => (
			<ListTable
				id="topRookies"
				initial={BY_ABILITY}
				columns={[...playerColumns(ctx), pickColumn]}
				rows={view.playersTopRookies}
				rowKey={(p) => p.pid}
				isSubject={isUser(ctx)}
			/>
		),
	},
	{
		id: "biggestChanges",
		count: (view) => movingTeams(view).length,
		body: (view, ctx) => (
			<ListTable
				id="biggestChanges"
				initial={BY_RATING}
				columns={teamColumns(ctx)}
				rows={movingTeams(view)}
				rowKey={(t) => t.tid}
				isSubject={isUser(ctx)}
				groupOf={byDirection}
			/>
		),
	},
	{
		id: "development",
		count: (view) => movingPlayers(view).length,
		body: (view, ctx) => (
			<ListTable
				id="development"
				initial={BY_ABILITY}
				columns={playerColumns(ctx)}
				rows={movingPlayers(view)}
				rowKey={(p) => p.pid}
				isSubject={isUser(ctx)}
				groupOf={byDirection}
			/>
		),
	},
	{
		id: "onTheMove",
		count: (view) => view.playersNewTeam.length,
		body: (view, ctx) => (
			<ListTable
				id="onTheMove"
				initial={BY_ABILITY}
				columns={[...playerColumns(ctx), fromColumn(ctx)]}
				rows={view.playersNewTeam}
				rowKey={(p) => p.pid}
				isSubject={isUser(ctx)}
			/>
		),
	},
];

const TITLES: Record<ListId, { title: string; sub?: string }> = {
	contenders: {
		title: copy.seasonPreview.panels.contenders,
		sub: copy.seasonPreview.panels.contendersMeta,
	},
	topPlayers: { title: copy.seasonPreview.panels.topPlayers },
	topRookies: { title: copy.seasonPreview.panels.topRookies },
	biggestChanges: {
		title: copy.seasonPreview.panels.biggestChanges,
		sub: copy.seasonPreview.panels.biggestChangesMeta,
	},
	development: {
		title: copy.seasonPreview.panels.development,
		sub: copy.seasonPreview.panels.developmentMeta,
	},
	onTheMove: {
		title: copy.seasonPreview.panels.onTheMove,
		sub: copy.seasonPreview.panels.onTheMoveMeta,
	},
};

// A list with nobody in it, such as movers in a league's first season, is left out of the choices instead of shown empty
const Filters = ({
	view,
	available,
	list,
	onList,
}: {
	view: PreviewView;
	available: ListDef[];
	list: ListId;
	onList: (id: ListId) => void;
}) => (
	<FilterBar>
		<Select
			aria-label={copy.seasonPreview.listLabel}
			value={list}
			onChange={(e) => {
				const next = available.find((def) => def.id === e.target.value);
				if (next) {
					onList(next.id);
				}
			}}
		>
			{available.map((def) => (
				<option key={def.id} value={def.id}>
					{TITLES[def.id].title}
				</option>
			))}
		</Select>
		<SeasonSelect value={view.season} onChange={goTo} />
	</FilterBar>
);

// Who to watch before a season starts, read from the scouts' view of every roster
const SeasonPreview = (view: PreviewView) => {
	const ctx = useCtx(view);
	const [chosen, setChosen] = useViewState<ListId>("list", "contenders");
	const available = LISTS.filter((def) => def.count(view) > 0);
	const current = available.find((def) => def.id === chosen) ?? available[0];
	return (
		<ExplorerLayout
			header={{
				title: copy.seasonPreview.title,
				context: fill(copy.seasonPreview.context, { season: view.season }),
				facts: factsOf(view),
			}}
			filters={
				<Filters
					view={view}
					available={available}
					list={current?.id ?? "contenders"}
					onList={setChosen}
				/>
			}
		>
			{current ? (
				<Panel key={current.id} {...TITLES[current.id]} flush>
					{current.body(view, ctx)}
				</Panel>
			) : null}
		</ExplorerLayout>
	);
};

export default SeasonPreview;
