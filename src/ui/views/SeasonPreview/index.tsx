import { navigateLeague } from "../../util/links.ts";
import type { ReactNode } from "react";
import {
	Table,
	EntityHeader,
	Grid,
	Page,
	Panel,
	StatGrid,
	type Column,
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
	movingPlayers,
	movingTeams,
	summaryItems,
	type PreviewView,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";

const goTo = (season: number) => navigateLeague(["season_preview", season]);

type ListProps<Row> = {
	title: string;
	sub?: string;
	columns: Column<Row>[];
	rows: Row[];
	rowKey: (row: Row) => number;
	isSubject: (row: Row) => boolean;
	groupOf?: (row: Row) => { key: string; label: ReactNode };
	span?: 6 | 12;
};

// A list with nobody in it, such as movers in a league's first season, is left out rather than shown empty
const ListPanel = <Row,>({ title, sub, span = 6, ...table }: ListProps<Row>) =>
	table.rows.length === 0 ? null : (
		<Panel title={title} sub={sub} span={span} flush>
			<Table {...table} dense />
		</Panel>
	);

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

type PanelsProps = { view: PreviewView; ctx: ReturnType<typeof useCtx> };

const isUser = (ctx: PanelsProps["ctx"]) => (row: { tid: number }) =>
	row.tid === ctx.userTid;

const LeaderPanels = ({ view, ctx }: PanelsProps) => (
	<>
		<ListPanel
			title={copy.seasonPreview.panels.contenders}
			sub={copy.seasonPreview.panels.contendersMeta}
			span={12}
			columns={[...teamColumns(ctx), keyPlayersColumn]}
			rows={view.teamsTop}
			rowKey={(t) => t.tid}
			isSubject={isUser(ctx)}
		/>
		<ListPanel
			title={copy.seasonPreview.panels.topPlayers}
			columns={playerColumns(ctx)}
			rows={view.playersTop}
			rowKey={(p) => p.pid}
			isSubject={isUser(ctx)}
		/>
		<ListPanel
			title={copy.seasonPreview.panels.topRookies}
			columns={[...playerColumns(ctx), pickColumn]}
			rows={view.playersTopRookies}
			rowKey={(p) => p.pid}
			isSubject={isUser(ctx)}
		/>
	</>
);

const MoverPanels = ({ view, ctx }: PanelsProps) => (
	<>
		<ListPanel
			title={copy.seasonPreview.panels.biggestChanges}
			sub={copy.seasonPreview.panels.biggestChangesMeta}
			columns={teamColumns(ctx)}
			rows={movingTeams(view)}
			rowKey={(t) => t.tid}
			isSubject={isUser(ctx)}
			groupOf={byDirection}
		/>
		<ListPanel
			title={copy.seasonPreview.panels.development}
			sub={copy.seasonPreview.panels.developmentMeta}
			columns={playerColumns(ctx)}
			rows={movingPlayers(view)}
			rowKey={(p) => p.pid}
			isSubject={isUser(ctx)}
			groupOf={byDirection}
		/>
		<ListPanel
			title={copy.seasonPreview.panels.onTheMove}
			sub={copy.seasonPreview.panels.onTheMoveMeta}
			columns={[...playerColumns(ctx), fromColumn(ctx)]}
			rows={view.playersNewTeam}
			rowKey={(p) => p.pid}
			isSubject={isUser(ctx)}
		/>
	</>
);

// Who to watch before a season starts, read from the scouts' view of every roster
const SeasonPreview = (view: PreviewView) => {
	useTitleBar({
		title: copy.seasonPreview.pageTitle,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "seasonPreview",
		},
		hideBar: true,
	});
	const ctx = useCtx(view);
	return (
		<Page>
			<EntityHeader
				context={fill(copy.seasonPreview.context, { season: view.season })}
				title={copy.seasonPreview.title}
				actions={<SeasonSelect value={view.season} onChange={(s) => goTo(s)} />}
				summary={<StatGrid items={summaryItems(view)} size="sm" />}
			/>
			<Grid>
				<LeaderPanels view={view} ctx={ctx} />
				<MoverPanels view={view} ctx={ctx} />
			</Grid>
		</Page>
	);
};

export default SeasonPreview;
