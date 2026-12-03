import { copy } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, navigateLeague, teamUrl } from "../../util/links.ts";
import useLocalStorageState from "use-local-storage-state";
import { getCols } from "../../util/getCols.ts";
import {
	Button,
	Table,
	Divider,
	EmptyState,
	EntityHeader,
	Grid,
	KeyValues,
	Page,
	Panel,
	Segmented,
	StatGrid,
	TeamMark,
	useColumnSort,
	usePages,
	type Column,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { retireJersey } from "./Players.tsx";
import RetiredJerseyNumbers from "./RetiredJerseyNumbers.tsx";
import {
	careerStat,
	franchiseDetails,
	franchiseStats,
	isTitle,
	seasonsFor,
	statusOf,
	summaryItems,
	totalsFor,
	type Franchise,
	type FranchisePlayer,
	type Scope,
	type SeasonEntry,
	type TeamHistoryView,
} from "./model.ts";
import { WinChart } from "./WinChart.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";

const PLAYER_PAGE = 50;
const SEASON_PAGE = 25;

const SCOPES: { id: Scope; label: string }[] = [
	{ id: "all", label: copy.terms.allSeasons.label },
	{ id: "gm", label: copy.teamHistory.gmScope },
];

const goTo = (slug: string) => navigateLeague(["team_history", slug]);

// Real seasons from before the league began have no roster to open
export const seasonColumns = (
	gmSeasons: ReadonlySet<number>,
	realSeasons: ReadonlySet<SeasonEntry> = new Set(),
): Column<SeasonEntry>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		cell: (h) =>
			realSeasons.has(h) ? (
				h.season
			) : (
				<a href={teamUrl("roster", h.tid, h.season)}>{h.season}</a>
			),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (h) => helpers.formatRecord(h),
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		wrap: true,
		cell: (h) => (
			<>
				{isTitle(h) ? <strong>{h.roundsWonText}</strong> : h.roundsWonText}
				{gmSeasons.has(h.season) || h.note ? (
					<Text tone="sub">
						{[
							gmSeasons.has(h.season) ? copy.teamHistory.youWereGm : "",
							h.note ?? "",
						]
							.filter(Boolean)
							.join(". ")}
					</Text>
				) : null}
			</>
		),
	},
];

const statColumns = (stats: readonly string[]): Column<FranchisePlayer>[] =>
	stats.map((stat) => {
		const col = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			sortValue: stat === "keyStats" ? undefined : (p) => careerStat(p, stat),
			align: stat === "keyStats" ? "left" : "right",
			wrap: stat === "keyStats",
			cell: (p) =>
				stat === "keyStats"
					? String((p.careerStats as Record<string, unknown>).keyStats ?? "")
					: helpers.roundStat(careerStat(p, stat) ?? 0, stat),
		};
	});

export type PlayerCtx = {
	tid: number;
	stats: readonly string[];
	canRetire: boolean;
	season: number;
};

const retireColumn = ({ tid, season }: PlayerCtx): Column<FranchisePlayer> => ({
	key: "retire",
	label: <VisuallyHidden>{copy.teamHistory.actions}</VisuallyHidden>,
	cell: (p) =>
		Object.keys(p.retirableJerseyNumbers).length > 0 && p.tid !== tid ? (
			<Button onClick={() => void retireJersey(p, tid, season)}>
				{copy.teamHistory.retireJersey}
			</Button>
		) : null,
});

const playerColumns = (ctx: PlayerCtx): Column<FranchisePlayer>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (p) => p.lastName,
		cell: (p) => (
			<PlayerCell
				pid={p.pid}
				name={fullName(p)}
				sub={[p.pos, statusOf(p, ctx.tid)]}
			/>
		),
	},
	...statColumns(ctx.stats),
	{
		key: "rings",
		label: copy.terms.titles.label,
		sortValue: (p) => p.numRings,
		cell: (p) => p.numRings || "",
	},
	{
		key: "last",
		label: copy.teamHistory.lastSeason,
		sortValue: (p) => p.lastYr,
		cell: (p) => p.lastYr,
	},
	...(ctx.canRetire ? [retireColumn(ctx)] : []),
];

export const PlayersPanel = ({
	ctx,
	players,
	meta,
}: {
	ctx: PlayerCtx;
	players: FranchisePlayer[];
	meta: string;
}) => {
	const columns = playerColumns(ctx);
	const { sort, rows } = useColumnSort(players, columns, {
		key: "av",
		dir: "desc",
	});
	const { shown, pager } = usePages(rows, PLAYER_PAGE);
	return (
		<Panel title={copy.terms.players.label} meta={meta} span={8} flush>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(p) => p.pid}
				isSubject={(p) => p.tid === ctx.tid}
				sort={sort}
				dense
			/>
			{pager}
		</Panel>
	);
};

export const SeasonsPanel = ({
	columns,
	rows,
}: {
	columns: Column<SeasonEntry>[];
	rows: SeasonEntry[];
}) => {
	const { shown, pager } = usePages(rows, SEASON_PAGE);
	return (
		<Panel title={copy.terms.seasons.label} span={4} flush>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(h) => h.season}
				isSubject={isTitle}
				dense
			/>
			{pager}
		</Panel>
	);
};

const useScope = (view: TeamHistoryView) => {
	const [stored, setStored] = useLocalStorageState<Scope>("teamHistoryScope", {
		defaultValue: "all",
	});
	return [view.userTotals ? stored : "all", setStored] as const;
};

const FranchisePanel = ({
	franchise,
	players,
}: {
	franchise: Franchise;
	players: readonly FranchisePlayer[];
}) => (
	<Panel title={copy.teamHistory.franchise.title} span={12}>
		<StatGrid items={franchiseStats(franchise)} size="sm" />
		<Divider />
		<KeyValues items={franchiseDetails(franchise, players)} />
	</Panel>
);

// A franchise's whole story on one page: totals, every season, the players who made it and the numbers it retired
const TeamHistory = (view: TeamHistoryView) => {
	useTitleBar({
		title: copy.teamHistory.pageTitle,
		hideBar: true,
		dropdown: {
			fields: [{ key: "team", options: { type: "teams" }, value: view.tid }],
			view: "teamHistory",
		},
	});
	const { teamInfoCache, godMode, season, userTid } = useLocal([
		"teamInfoCache",
		"godMode",
		"season",
		"userTid",
	]);
	const [scope, setScope] = useScope(view);
	const info = teamInfoCache[view.tid];
	const canEdit = godMode || view.tid === userTid;
	const ctx: PlayerCtx = {
		tid: view.tid,
		stats: view.stats,
		canRetire: canEdit,
		season,
	};
	const players =
		scope === "gm" && view.userPlayers ? view.userPlayers : view.players;
	return (
		<Page>
			<EntityHeader
				media={<TeamMark team={markOfInfo(info)} size="xl" />}
				context={copy.teamHistory.context}
				title={info ? `${info.region} ${info.name}` : ""}
				actions={
					<>
						{view.userTotals ? (
							<Segmented
								label={copy.terms.seasons.label}
								items={SCOPES}
								value={scope}
								onChange={setScope}
							/>
						) : null}
						<TeamSelect value={view.tid} onChange={(_, slug) => goTo(slug)} />
					</>
				}
				summary={
					<StatGrid items={summaryItems(totalsFor(view, scope))} size="sm" />
				}
			/>
			<Grid>
				{view.franchise ? (
					<FranchisePanel franchise={view.franchise} players={view.players} />
				) : null}
				<WinChart
					history={seasonsFor(view, scope)}
					seriesLabel={info?.region ?? copy.teamHistory.chart.winPct}
					span={12}
				/>
				<SeasonsPanel
					columns={seasonColumns(
						new Set(scope === "gm" ? [] : view.userSeasons),
						new Set(view.realHistory),
					)}
					rows={seasonsFor(view, scope)}
				/>
				<PlayersPanel
					ctx={ctx}
					players={players as FranchisePlayer[]}
					meta={copy.teamHistory.careerTotalsMeta}
				/>
				<Panel title={copy.teamHistory.retiredNumbers} span={12}>
					{view.retiredJerseyNumbers.length === 0 && !canEdit ? (
						<EmptyState>{copy.teamHistory.noNumbersRetired}</EmptyState>
					) : (
						<RetiredJerseyNumbers
							bare
							godMode={godMode}
							players={view.players}
							retiredJerseyNumbers={view.retiredJerseyNumbers}
							season={season}
							tid={view.tid}
							userTid={userTid}
						/>
					)}
				</Panel>
			</Grid>
		</Page>
	);
};

export default TeamHistory;
