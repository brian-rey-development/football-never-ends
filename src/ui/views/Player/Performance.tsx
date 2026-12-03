import { medianOr } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import {
	Key,
	KeyItem,
	Panel,
	PercentileBars,
	SupportTable,
	type PercentileGroup,
	type PercentileHeads,
	type SupportRow,
	StatGrid,
	Divider,
	Select,
	Table,
	useColumnSort,
	type Column,
	type Span,
} from "@fne/ui";
import { useState, type ReactNode } from "react";
import {
	formatProfileValue,
	type ProfileAxis,
	type ProfileGame,
	type ProfileGames,
	type ProfileKickBucket,
	type ProfileLead,
	type ProfileMarket,
	type ProfileMetric,
	type ProfileMetricGroup,
	type ProfileValueFormat,
	type ProfilePerformance,
} from "@fne/football";
import { Columns, TITLED_BOTTOM, TITLED_TOP } from "@fne/ui";
import { Distribution } from "@fne/ui";
import { KickField } from "../../components/domain/KickField.tsx";
import { Scatter, type ScatterPoint } from "@fne/ui";
import type { MenuItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { teamSlug, teamUrl } from "../../util/links.ts";
import { money } from "../../components/domain/money.ts";

const fmt = (format: ProfileValueFormat) => (value: number) =>
	formatProfileValue(value, format);

const CHART_HEIGHT = 300;
const KICK_HEIGHT = 220;
const MARKET_HEIGHT = 320;
const KICK_RANGES = [
	[18, 30],
	[30, 40],
	[40, 50],
	[50, 62],
] as const;

const metricValue = (m: ProfileMetric) => formatProfileValue(m.value, m.format);
const metricMedian = (m: ProfileMetric) =>
	formatProfileValue(m.median, m.format);

const rankingGroups = (groups: ProfileMetricGroup[]): PercentileGroup[] =>
	groups.map((group) => ({
		name: group.name,
		rows: group.metrics.map((m) => ({
			key: m.key,
			label: m.label,
			percentile: m.percentile,
			value: metricValue(m),
			median: metricMedian(m),
		})),
	}));

const supportRows = (metrics: ProfileMetric[]): SupportRow[] =>
	metrics.map((m) => ({
		key: m.key,
		label: m.label,
		value: metricValue(m),
		median: metricMedian(m),
	}));

const HEADS: PercentileHeads = {
	percentile: copy.player.performance.percentileHead,
	value: copy.player.performance.valueHead,
	median: copy.player.performance.medianHead,
	scale: [
		copy.player.performance.scaleLow,
		copy.player.performance.scaleMid,
		copy.player.performance.scaleHigh,
	],
};

const SeasonLine = ({ performance }: { performance: ProfilePerformance }) => (
	<StatGrid
		size="sm"
		columns={performance.seasonLine.length}
		items={performance.seasonLine.map((cell) => ({
			label: cell.label,
			value: cell.value,
		}))}
	/>
);

const poolNote = (performance: ProfilePerformance, pos: string) =>
	performance.qualified
		? fill(copy.player.performance.qualifiedPool, {
				count: performance.poolSize,
				pos,
			})
		: copy.player.performance.belowMinimum;

const SideSection = ({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) => (
	<section>
		<h3 className="ds-pctl-title">{title}</h3>
		{children}
	</section>
);

export const SeasonBlock = ({
	performance,
	pos,
	title,
	actions,
}: {
	performance: ProfilePerformance;
	pos: string;
	title?: string;
	actions?: ReactNode;
}) => (
	<Panel
		actions={actions}
		title={
			title ??
			fill(copy.player.performance.seasonTitle, {
				season: performance.season,
			})
		}
		span={12}
	>
		<SeasonLine performance={performance} />
		<Divider />
		<div className="ds-pctl-layout">
			<section className="ds-pctl-main">
				<h3 className="ds-pctl-title">
					{copy.player.performance.rankings}
					<span className="ds-pctl-meta">{poolNote(performance, pos)}</span>
				</h3>
				<PercentileBars
					label={copy.player.performance.rankings}
					ranked={performance.qualified}
					heads={HEADS}
					groups={rankingGroups(performance.groups)}
				/>
			</section>
			<aside className="ds-pctl-side">
				{performance.supporting.length > 0 ? (
					<SideSection title={copy.player.performance.supporting}>
						<SupportTable
							label={copy.player.performance.supporting}
							heads={HEADS}
							rows={supportRows(performance.supporting)}
						/>
					</SideSection>
				) : null}
			</aside>
		</div>
	</Panel>
);

const ScatterKey = ({
	name,
	abbrev,
}: {
	name: string;
	abbrev: string | undefined;
}) => (
	<Key>
		<KeyItem kind="dot" color="var(--accent)">
			{name}
		</KeyItem>
		{abbrev ? <KeyItem kind="ring">{abbrev}</KeyItem> : null}
		<KeyItem kind="dot">{copy.player.performance.otherQualified}</KeyItem>
		<KeyItem kind="dashed">{copy.terms.positionMedian.label}</KeyItem>
	</Key>
);

const axisFor = (axis: ProfileAxis, median: number) => ({
	label: axis.label,
	format: fmt(axis.format),
	median,
	invert: axis.lowerIsBetter,
});

const compareHref = (subjectPid: number, otherPid: number, season: number) =>
	helpers.leagueUrl([
		"compare_players",
		`${subjectPid}-${season}-r,${otherPid}-${season}-r`,
	]);

const dotActions =
	(subjectPid: number, season: number) =>
	(p: ScatterPoint): MenuItem[] =>
		p.subject
			? []
			: [
					{
						id: "profile",
						label: copy.player.performance.dotProfile,
						icon: "account",
						href: helpers.leagueUrl(["player", p.id]),
					},
					{
						id: "compare",
						label: copy.player.performance.dotCompare,
						icon: "compare",
						href: compareHref(subjectPid, p.id, season),
					},
				];

const LeadChart = ({
	lead,
	name,
	season,
}: {
	lead: ProfileLead;
	name: string;
	season: number | undefined;
}) => {
	if (lead.kind === "distribution") {
		return (
			<Distribution
				values={lead.values}
				subject={lead.subject}
				subjectLabel={name}
				median={lead.median}
				format={fmt(lead.axis.format)}
				height={CHART_HEIGHT}
				top={TITLED_TOP}
				bottom={TITLED_BOTTOM}
				label={lead.title}
			/>
		);
	}
	const points = lead.points.map((p) => ({ ...p, id: p.pid }));
	const subjectPid = points.find((p) => p.subject)?.id;
	const canAct = season !== undefined && subjectPid !== undefined;
	return (
		<Scatter
			points={points}
			x={axisFor(
				lead.x,
				medianOr(
					points.map((p) => p.x),
					0,
				),
			)}
			y={axisFor(
				lead.y,
				medianOr(
					points.map((p) => p.y),
					0,
				),
			)}
			height={CHART_HEIGHT}
			top={TITLED_TOP}
			label={lead.title}
			menu={canAct ? dotActions(subjectPid, season) : undefined}
		/>
	);
};

// Keys sit under the charts, so both panels of a row open with one line of title and their plots start and end at the same heights
export const LeadBlock = ({
	lead,
	name,
	abbrev,
	span,
	season,
}: {
	lead: ProfileLead;
	name: string;
	abbrev: string | undefined;
	span: Span;
	// Set on a pro profile, where a dot opens a menu to compare or open its player. Without it dots only name themselves
	season?: number;
}) => (
	<Panel title={lead.title} span={span}>
		<LeadChart lead={lead} name={name} season={season} />
		{lead.kind === "scatter" ? (
			<ScatterKey name={name} abbrev={abbrev} />
		) : null}
	</Panel>
);

const matchup = (game: ProfileGame) =>
	fill(copy.players.shared.matchup, {
		venue: game.home
			? copy.players.shared.venue.home
			: copy.players.shared.venue.away,
		opp: game.opp,
	});

const GameTip = ({ games, i }: { games: ProfileGames; i: number }) => {
	const game = games.rows[i]!;
	return (
		<>
			<b>
				{fill(copy.player.performance.gameTip, {
					week: game.week,
					matchup: matchup(game),
				})}
			</b>
			{fill(copy.player.performance.gameTipLine, {
				result: game.result,
				metric: games.metric.short,
				value: formatProfileValue(game.value, games.metric.format),
			})}
		</>
	);
};

// A week chart of zeros has nothing to compare, so the lead chart takes the row instead
export const hasGameValues = (games: ProfileGames | undefined) =>
	games?.rows.some((game) => game.value !== 0) ?? false;

export const GamesBlock = ({
	games,
	span,
}: {
	games: ProfileGames;
	span: Span;
}) => {
	const columns = games.rows.map((game, i) => ({
		id: game.gid,
		label: String(game.week),
		value: game.value,
		tip: <GameTip games={games} i={i} />,
	}));
	return (
		<Panel title={copy.player.performance.weekly} span={span}>
			<Columns
				columns={columns}
				reference={games.reference}
				yLabel={games.metric.label}
				format={fmt(games.metric.format)}
				lowerIsBetter={games.metric.lowerIsBetter}
				height={CHART_HEIGHT}
				label={games.metric.label}
				axisLabel={copy.terms.week.label}
			/>
			<Key>
				<KeyItem kind="dashed">
					{fill(copy.player.performance.positionMedianValue, {
						value: formatProfileValue(games.reference, games.metric.format),
					})}
				</KeyItem>
			</Key>
		</Panel>
	);
};

export const KickBlock = ({ kicks }: { kicks: ProfileKickBucket[] }) => {
	const zones = kicks.map((k, i) => ({
		...k,
		from: KICK_RANGES[i]![0],
		to: KICK_RANGES[i]![1],
	}));
	return (
		<Panel
			title={copy.player.performance.fieldGoals}
			span={12}
			actions={
				<Key>
					<KeyItem kind="dot" color="var(--accent)">
						{copy.player.performance.makeRate}
					</KeyItem>
					<KeyItem kind="tick">{copy.player.performance.leagueRate}</KeyItem>
				</Key>
			}
		>
			<KickField
				zones={zones}
				height={KICK_HEIGHT}
				label={copy.player.performance.fieldGoals}
			/>
		</Panel>
	);
};

export const MarketBlock = ({
	market,
	name,
	abbrev,
}: {
	market: ProfileMarket;
	name: string;
	abbrev: string | undefined;
}) => {
	const [key, setKey] = useState(market.metrics[0]!.key);
	const metric =
		market.metrics.find((m) => m.key === key) ?? market.metrics[0]!;
	const points = market.points.map((p) => ({
		id: p.pid,
		name: p.name,
		x: p.salary,
		y: p.values[metric.key] ?? 0,
		mine: p.mine,
		subject: p.subject,
		href: p.subject ? undefined : helpers.leagueUrl(["player", p.pid]),
	}));
	const select = (
		<Select
			aria-label={copy.player.performance.valueMeasure}
			value={metric.key}
			onChange={(event) => setKey(event.target.value)}
		>
			{market.metrics.map((m) => (
				<option key={m.key} value={m.key}>
					{m.label}
				</option>
			))}
		</Select>
	);
	return (
		<Panel
			title={copy.player.performance.contractValue}
			span={7}
			actions={select}
		>
			<Scatter
				points={points}
				x={{
					label: copy.player.performance.salaryThisSeason,
					format: money,
					median: medianOr(
						points.map((p) => p.x),
						0,
					),
				}}
				y={axisFor(metric, market.medians[metric.key] ?? 0)}
				region={copy.player.performance.cheaperAndBetter}
				height={MARKET_HEIGHT}
				label={copy.player.performance.contractValue}
			/>
			<ScatterKey name={name} abbrev={abbrev} />
		</Panel>
	);
};

// Box score cells arrive formatted, so they sort by their leading number when they have one
const cellSortValue = (text: string | undefined) => {
	const value = Number.parseFloat((text ?? "").replaceAll(",", ""));
	return Number.isNaN(value) ? text : value;
};

const RESULT_CLASS: Record<string, string> = { W: "ds-win", L: "ds-loss" };

const boxScoreUrl = (game: ProfileGame, season: number) =>
	game.tid === undefined
		? undefined
		: helpers.leagueUrl(["game_log", teamSlug(game.tid), season, game.gid]);

const ResultCell = ({
	game,
	season,
}: {
	game: ProfileGame;
	season: number | undefined;
}) => {
	const className = RESULT_CLASS[game.result.charAt(0)];
	const href = season === undefined ? undefined : boxScoreUrl(game, season);
	return href ? (
		<a className={className} href={href}>
			{game.result}
		</a>
	) : (
		<span className={className}>{game.result}</span>
	);
};

const OpponentCell = ({
	game,
	season,
}: {
	game: ProfileGame;
	season: number | undefined;
}) =>
	game.oppTid === undefined || season === undefined ? (
		<>{matchup(game)}</>
	) : (
		<a href={teamUrl("roster", game.oppTid, season)}>{matchup(game)}</a>
	);

const gameColumns = (games: ProfileGames): Column<ProfileGame>[] => [
	{
		key: "week",
		label: copy.terms.week.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (game) => game.week,
		cell: (game) => game.week,
	},
	{
		key: "opp",
		label: copy.terms.opponent.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (game) => game.opp,
		cell: (game) => <OpponentCell game={game} season={games.season} />,
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		sortValue: (game) => game.result,
		cell: (game) => <ResultCell game={game} season={games.season} />,
	},
	...games.columns.map((label, i): Column<ProfileGame> => ({
		key: `cell-${label}`,
		label,
		sortValue: (game) => cellSortValue(game.cells[i]),
		cell: (game) => game.cells[i],
	})),
	{
		key: "metric",
		label: games.metric.short,
		tip: games.metric.label,
		sortValue: (game) => game.value,
		cell: (game) => formatProfileValue(game.value, games.metric.format),
	},
];

export const GameLog = ({ games }: { games: ProfileGames }) => {
	const columns = gameColumns(games);
	const sorted = useColumnSort(games.rows, columns, {
		key: "week",
		dir: "asc",
	});
	return (
		<Panel title={copy.player.tabs.games} span={12}>
			<Table
				columns={columns}
				rows={sorted.rows}
				rowKey={(game) => game.gid}
				sort={sorted.sort}
			/>
		</Panel>
	);
};
