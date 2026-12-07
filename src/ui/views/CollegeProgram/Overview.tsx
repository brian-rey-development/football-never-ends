import { signed } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import {
	Table,
	EmptyState,
	Key,
	KeyItem,
	Panel,
	PercentileBars,
	recordText,
	scoreText,
	Tip,
	useColumnSort,
	usePages,
	type PercentileHeads,
	type PercentileRow,
	type Column,
	Text,
} from "@fne/ui";
import { Columns, StatLine } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { WinChart } from "./WinChart.tsx";
import { CurrentRole, roleSortValue } from "./boardColumns.tsx";
import {
	draftClassUrl,
	noGamesText,
	PlayerLink,
	standingText,
} from "./parts.tsx";

type Page = NonNullable<
	Extract<View<"collegeProgram">, { building: false }>["page"]
>;
type Overview = Page["overview"];
type Margin = Overview["margins"][number];
type Percentile = Overview["percentiles"][number];
type Leader = Overview["leaders"][number];
type History = Overview["history"][number];
type Prospect = Overview["prospects"][number];

const CHART_HEIGHT = 240;
const MIN_BARS = 2;
// An opponent's name runs to five letters, wider than the slot of one game in a season of sixteen
const OPPONENT_LABEL_ROWS = 2;
const PROGRAM = copy.college.program;
const OVERVIEW = PROGRAM.overview;
const WHERE_TEXT = {
	vs: OVERVIEW.margin.vs,
	at: OVERVIEW.margin.at,
	neutral: OVERVIEW.margin.vs,
} as const;
const TITLE_TEXT = {
	national: PROGRAM.header.nationalChampion,
	conference: PROGRAM.header.conferenceChampion,
} as const;

const marginTip = (bar: Margin) => (
	<>
		<b>{fill(OVERVIEW.margin.week, { week: bar.week })}</b>
		{bar.won ? OVERVIEW.margin.won : OVERVIEW.margin.lost}{" "}
		{scoreText(bar.pts, bar.oppPts)} {WHERE_TEXT[bar.where]} {bar.opponent}
		{bar.where === "neutral" ? OVERVIEW.margin.neutralSite : ""}
	</>
);

const marginEmpty = (games: number, kept: boolean) =>
	games === 0 ? noGamesText(kept) : OVERVIEW.margin.onlyOne;

const MarginPanel = ({
	margins,
	kept,
}: {
	margins: Margin[];
	kept: boolean;
}) => (
	<Panel
		title={OVERVIEW.margin.title}
		meta={countText(margins.length, copy.gameShared.units.game)}
		span={6}
		actions={
			<Key>
				<KeyItem kind="square" color="var(--accent)">
					{OVERVIEW.margin.win}
				</KeyItem>
				<KeyItem kind="square">{OVERVIEW.margin.loss}</KeyItem>
			</Key>
		}
	>
		{margins.length < MIN_BARS ? (
			<EmptyState>{marginEmpty(margins.length, kept)}</EmptyState>
		) : (
			<Columns
				columns={margins.map((bar, i) => ({
					id: i,
					label: bar.opponent,
					value: bar.margin,
					muted: !bar.won,
					tip: marginTip(bar),
				}))}
				yLabel={OVERVIEW.margin.yLabel}
				format={(v) => signed(v, 0)}
				height={CHART_HEIGHT}
				label={OVERVIEW.margin.chartLabel}
				fill
				labelRows={OPPONENT_LABEL_ROWS}
			/>
		)}
	</Panel>
);

const PERCENTILE_HEADS: PercentileHeads = {
	percentile: OVERVIEW.percentiles.percentileHead,
	value: OVERVIEW.percentiles.valueHead,
	median: OVERVIEW.percentiles.medianHead,
	scale: [
		copy.player.performance.scaleLow,
		copy.player.performance.scaleMid,
		copy.player.performance.scaleHigh,
	],
};

const figure = (row: Percentile, value: number) =>
	`${value.toFixed(row.digits)}${row.unit ?? ""}`;

const percentileRow = (row: Percentile): PercentileRow => ({
	key: row.key,
	label: row.tip ? <Tip tip={row.tip}>{row.label}</Tip> : row.label,
	percentile: row.percentile,
	neutral: row.neutral,
	value: figure(row, row.value),
	median: figure(row, row.median),
});

// The same rankings as a player's profile: a track to the percentile with the number in its circle, then the program's figure against the national median
const PercentilePanel = ({
	rows,
	programs,
	kept,
}: {
	rows: Percentile[];
	programs: number;
	kept: boolean;
}) => (
	<Panel
		title={OVERVIEW.percentiles.title}
		meta={fill(OVERVIEW.percentiles.meta, { programs })}
	>
		{rows.length === 0 ? (
			<EmptyState>{noGamesText(kept)}</EmptyState>
		) : (
			<PercentileBars
				label={OVERVIEW.percentiles.title}
				ranked
				heads={PERCENTILE_HEADS}
				groups={[{ rows: rows.map(percentileRow) }]}
			/>
		)}
	</Panel>
);

const leaderColumns = (season: number): Column<Leader>[] => [
	{
		key: "leader",
		label: OVERVIEW.leaders.leader,
		align: "left",
		cell: ({ category, leader }) => (
			<>
				{leader ? (
					<b>
						<PlayerLink pid={leader.pid} name={leader.name} />
					</b>
				) : null}
				<Text tone="sub">{category}</Text>
			</>
		),
	},
	{
		key: "line",
		label: season,
		align: "left",
		cell: ({ leader }) => (leader ? <StatLine line={leader.line} /> : ""),
	},
	{
		key: "epa",
		...OVERVIEW.leaders.epa,
		cell: ({ leader }) =>
			leader?.advanced ? (
				<>
					{leader.advanced.value}
					<Text tone="sub">{leader.advanced.unit}</Text>
				</>
			) : (
				""
			),
	},
];

const LeadersPanel = ({
	leaders,
	season,
	kept,
}: {
	leaders: Leader[];
	season: number;
	kept: boolean;
}) => (
	<Panel
		title={OVERVIEW.leaders.title}
		meta={fill(OVERVIEW.leaders.meta, { season })}
		flush
	>
		{leaders.every((row) => !row.leader) ? (
			<EmptyState>{noGamesText(kept)}</EmptyState>
		) : (
			<Table
				dense
				columns={leaderColumns(season)}
				rows={leaders}
				rowKey={(row) => row.category}
			/>
		)}
	</Panel>
);

const HISTORY_COLUMNS: Column<History>[] = [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		cell: (row) => row.season,
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (row) => recordText(row.won, row.lost),
	},
	{
		key: "conf",
		...OVERVIEW.history.conf,
		cell: (row) => recordText(row.confWon, row.confLost),
	},
	{
		key: "rank",
		...OVERVIEW.history.rank,
		cell: (row) => row.rank,
	},
	{
		key: "coach",
		label: OVERVIEW.history.coach,
		align: "left",
		cell: (row) => row.coach,
	},
	{
		key: "title",
		label: OVERVIEW.history.titleColumn,
		align: "left",
		cell: (row) => (row.title ? TITLE_TEXT[row.title] : ""),
	},
];

const HISTORY_PAGE_SIZE = 25;

const HistoryPanel = ({ history }: { history: History[] }) => {
	const { shown, pager } = usePages(history, HISTORY_PAGE_SIZE);
	return (
		<Panel title={OVERVIEW.history.title} meta={OVERVIEW.history.meta} flush>
			<Table
				dense
				columns={HISTORY_COLUMNS}
				rows={shown}
				rowKey={(row) => row.season}
				empty={OVERVIEW.history.empty}
			/>
			{pager}
		</Panel>
	);
};

const ProspectName = ({ row }: { row: Prospect }) => (
	<>
		<PlayerLink pid={row.pid} name={row.name} />
		<Text tone="sub">{row.classLabel}</Text>
	</>
);

// The same cells as the draft board, so a prospect reads the same on both
const PROSPECT_COLUMNS: Column<Prospect>[] = [
	{
		key: "rank",
		...OVERVIEW.prospects.board,
		ascendingFirst: true,
		sortValue: (row) => row.rank,
		cell: (row) => row.rank,
	},
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.name,
		cell: (row) => <ProspectName row={row} />,
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.pos,
		cell: (row) => row.pos,
	},
	{
		key: "role",
		...copy.terms.currentRole,
		align: "left",
		sortValue: (row) => roleSortValue(row.role),
		cell: (row) => <CurrentRole role={row.role} />,
	},
	{
		key: "round",
		...OVERVIEW.prospects.projection,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.rank,
		cell: (row) => (
			<>
				{row.round}
				<Text tone="sub">{standingText(row.standing)}</Text>
			</>
		),
	},
];

const BOARD_ORDER = { key: "rank", dir: "asc" } as const;

const ProspectsPanel = ({
	prospects,
	draftYear,
}: {
	prospects: Prospect[];
	draftYear: number;
}) => {
	const { sort, rows } = useColumnSort(
		prospects,
		PROSPECT_COLUMNS,
		BOARD_ORDER,
	);
	return (
		<Panel
			title={OVERVIEW.prospects.title}
			meta={
				<a href={draftClassUrl()}>
					{fill(OVERVIEW.prospects.draftClass, { year: draftYear })}
				</a>
			}
			flush
		>
			<Table
				dense
				columns={PROSPECT_COLUMNS}
				rows={rows}
				rowKey={(row) => row.pid}
				sort={sort}
				empty={OVERVIEW.prospects.empty}
			/>
		</Panel>
	);
};

// This season's standing and results sit on the side, the leaders, the years and the prospects fill the wide panel
export const overviewParts = (page: Page, season: number) => ({
	side: (
		<>
			<PercentilePanel
				rows={page.overview.percentiles}
				programs={page.tiles.programs}
				kept={page.resultsKept}
			/>
			<MarginPanel margins={page.overview.margins} kept={page.resultsKept} />
		</>
	),
	main: (
		<>
			<LeadersPanel
				leaders={page.overview.leaders}
				season={season}
				kept={page.resultsKept}
			/>
			<WinChart history={page.overview.history} program={page.header.name} />
			<ProspectsPanel
				prospects={page.overview.prospects}
				draftYear={page.overview.draftYear}
			/>
			<HistoryPanel history={page.overview.history} />
		</>
	),
});
