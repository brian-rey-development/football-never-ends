import { navigateLeague, teamSlug } from "../../util/links.ts";
import type {
	FootballAnalytics,
	PairedRow,
	PlayerBar,
	TeamTabData,
	UnitRow,
} from "@fne/football";
import {
	BarList,
	Table,
	DivergingBar,
	Key,
	KeyItem,
	Meter,
	Panel,
	PairedBarList,
	PercentileTrack,
	type Column,
} from "@fne/ui";
import { Lines, type LineSeries } from "@fne/ui";
import { epa, fmt, pct, rankText, shortName } from "./format.ts";
import { playerUrl } from "../../util/links.ts";
import { copy, fill } from "../../copy.ts";

type Side = "offense" | "defense";

const WEEK_HEIGHT = 300;
const OUTCOME_CLASS = { W: "ds-win", L: "ds-loss", T: "ds-label" } as const;

const UnitPercentiles = ({
	side,
	rows,
	tracked,
}: {
	side: Side;
	rows: UnitRow[];
	tracked: boolean;
}) => (
	<Panel
		span={6}
		title={
			side === "offense"
				? copy.footballAnalytics.team.offense
				: copy.footballAnalytics.team.defense
		}
		meta={
			tracked
				? copy.footballAnalytics.team.percentileMeta
				: copy.footballAnalytics.team.boxPercentileMeta
		}
		tip={
			side === "defense" ? copy.footballAnalytics.team.defenseTip : undefined
		}
	>
		<BarList
			label={copy.footballAnalytics.team.percentilesLabel[side]}
			rows={rows.map((row) => ({
				key: row.metric.key,
				label: row.metric.label,
				note: rankText(row[side].rank),
				bar: <PercentileTrack percentile={row[side].percentile} />,
				value: fmt(row[side].value, row.metric.format, row.metric.key),
			}))}
		/>
	</Panel>
);

const yards = (v: number) => v.toFixed(1);

const weekLines = (tracked: boolean, offense: number, defense: number) =>
	tracked ? (
		<>
			{fill(copy.footballAnalytics.team.offenseEpa, { epa: epa(offense) })}
			<br />
			{fill(copy.footballAnalytics.team.defenseEpa, { epa: epa(defense) })}
		</>
	) : (
		<>
			{fill(copy.footballAnalytics.team.offenseYards, {
				yards: yards(offense),
			})}
			<br />
			{fill(copy.footballAnalytics.team.defenseYards, {
				yards: yards(defense),
			})}
		</>
	);

const weekTip = (tab: TeamTabData, tracked: boolean, i: number) => {
	const week = tab.weeks[i]!;
	return (
		<>
			<b>
				{fill(copy.footballAnalytics.team.weekTitle, {
					week: week.week,
					result: week.result,
					score: week.score,
					opponent: week.opponent,
				})}
			</b>
			{week.offense === undefined || week.defense === undefined
				? copy.footballAnalytics.team.untracked
				: weekLines(tracked, week.offense, week.defense)}
		</>
	);
};

const weekSeries = (tab: TeamTabData): LineSeries[] => [
	{
		key: "offense",
		label: copy.footballAnalytics.team.offense,
		tone: "accent",
		values: tab.weeks.map((w) => w.offense),
	},
	{
		key: "defense",
		label: copy.footballAnalytics.team.defenseAllowed,
		tone: "ink",
		values: tab.weeks.map((w) => w.defense),
	},
];

const openWeek = (data: FootballAnalytics, gid: number | undefined) => {
	if (gid !== undefined) {
		navigateLeague(["game_log", teamSlug(data.team.tid), data.season, gid]);
	}
};

const WeeklyEfficiency = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: TeamTabData;
}) => {
	const text = copy.footballAnalytics.team.efficiency;
	const tracked = data.tracked;
	return (
		<Panel
			span={12}
			title={text.title}
			meta={tracked ? text.meta : text.boxMeta}
			tip={tracked ? text.tip : text.boxTip}
		>
			<Lines
				height={WEEK_HEIGHT}
				label={tracked ? text.label : text.boxLabel}
				format={tracked ? epa : yards}
				x={tab.weeks.map((week) => ({
					key: week.gid,
					label: String(week.week),
					sub: week.result,
					subClass: OUTCOME_CLASS[week.result],
				}))}
				series={weekSeries(tab)}
				tip={(i) => weekTip(tab, tracked, i)}
				onPick={(i) => openWeek(data, tab.weeks[i]?.gid)}
			/>
		</Panel>
	);
};

const pairedDomain = (rows: PairedRow[]): [number, number] => [
	0,
	Math.max(
		0.0001,
		...rows.flatMap((r) => [
			r.offense,
			r.defense,
			r.offenseMedian,
			r.defenseMedian,
		]),
	),
];

const pairedSide = (
	value: number,
	median: number,
	domain: [number, number],
	format: (v: number) => string,
) => ({
	bar: <Meter value={value} domain={domain} tone="accent" reference={median} />,
	value: format(value),
});

const PairedPanel = ({
	title,
	tip,
	rows,
	format,
}: {
	title: string;
	tip: string;
	rows: PairedRow[];
	format: (v: number) => string;
}) => {
	const domain = pairedDomain(rows);
	return (
		<Panel span={6} title={title} tip={tip} actions={<MedianKey />}>
			<PairedBarList
				label={title}
				headings={[
					copy.footballAnalytics.team.offense,
					copy.footballAnalytics.team.defense,
				]}
				rows={rows.map((row) => ({
					key: row.key,
					label: row.label,
					left: pairedSide(row.offense, row.offenseMedian, domain, format),
					right: pairedSide(row.defense, row.defenseMedian, domain, format),
				}))}
			/>
		</Panel>
	);
};

const MedianKey = () => (
	<Key>
		<KeyItem kind="tick">{copy.footballAnalytics.team.medianKey}</KeyItem>
	</Key>
);

const maxAbs = (bars: PlayerBar[]) =>
	Math.max(0.0001, ...bars.map((b) => Math.abs(b.value)));

const PlayerLink = ({ bar }: { bar: PlayerBar }) => (
	<a href={playerUrl(bar.pid)}>{shortName(bar.name)}</a>
);

const DivergingPanel = ({
	title,
	tip,
	bars,
	lowerIsBetter,
}: {
	title: string;
	tip: string;
	bars: PlayerBar[];
	lowerIsBetter: boolean;
}) => {
	const max = maxAbs(bars);
	return (
		<Panel span={6} title={title} tip={tip}>
			<BarList
				label={title}
				rows={bars.map((bar) => ({
					key: String(bar.pid),
					label: <PlayerLink bar={bar} />,
					note: `${bar.pos}, ${bar.note}`,
					bar: (
						<DivergingBar
							value={bar.value}
							max={max}
							tone={bar.value > 0 !== lowerIsBetter ? "better" : "worse"}
						/>
					),
					value: epa(bar.value),
				}))}
			/>
		</Panel>
	);
};

const SackPanel = ({ bars }: { bars: PlayerBar[] }) => {
	const max = Math.max(1, ...bars.map((b) => b.value));
	return (
		<Panel
			span={6}
			title={copy.gameShared.stats.sacks}
			meta={copy.footballAnalytics.team.sacks.meta}
		>
			<BarList
				label={copy.footballAnalytics.team.sacks.label}
				rows={bars.map((bar) => ({
					key: String(bar.pid),
					label: <PlayerLink bar={bar} />,
					note: `${bar.pos}, ${bar.note}`,
					bar: <Meter value={bar.value} domain={[0, max]} tone="accent" />,
					value: bar.value.toFixed(bar.value % 1 === 0 ? 0 : 1),
				}))}
			/>
		</Panel>
	);
};

const unitColumns = (side: Side, heading: string): Column<UnitRow>[] => [
	{
		key: `${side}Value`,
		label: heading,
		cell: (row) => fmt(row[side].value, row.metric.format, row.metric.key),
	},
	{
		key: `${side}Rank`,
		label: copy.footballAnalytics.team.units.rank,
		cell: (row) => rankText(row[side].rank),
	},
	{
		key: `${side}Median`,
		label: copy.footballAnalytics.team.units.median,
		cell: (row) => fmt(row[side].median, row.metric.format, row.metric.key),
	},
];

const UnitTable = ({ rows }: { rows: UnitRow[] }) => (
	<Panel span={12} title={copy.footballAnalytics.team.units.title} flush>
		<Table
			rowKey={(row) => row.metric.key}
			rows={rows}
			columns={[
				{
					key: "metric",
					label: copy.footballAnalytics.team.units.metric,
					align: "left",
					cell: (row) => row.metric.label,
				},
				...unitColumns("offense", copy.footballAnalytics.team.offense),
				...unitColumns(
					"defense",
					copy.footballAnalytics.team.units.defenseAllowed,
				),
			]}
		/>
	</Panel>
);

const points = (v: number) => v.toFixed(2);

// Box score seasons have no valued plays or drives, so they keep the unit ranks, the weekly yards and the table
const BoxScoreTeam = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: TeamTabData;
}) => (
	<>
		<UnitPercentiles side="offense" rows={tab.units} tracked={false} />
		<UnitPercentiles side="defense" rows={tab.units} tracked={false} />
		<WeeklyEfficiency data={data} tab={tab} />
		<UnitTable rows={tab.units} />
	</>
);

const TrackedTeam = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: TeamTabData;
}) => (
	<>
		<UnitPercentiles side="offense" rows={tab.units} tracked />
		<UnitPercentiles side="defense" rows={tab.units} tracked />
		<WeeklyEfficiency data={data} tab={tab} />
		<PairedPanel
			title={copy.footballAnalytics.team.driveOutcomes.title}
			tip={copy.footballAnalytics.team.driveOutcomes.tip}
			rows={tab.driveOutcomes}
			format={pct}
		/>
		<PairedPanel
			title={copy.footballAnalytics.team.startingFieldPosition.title}
			tip={copy.footballAnalytics.team.startingFieldPosition.tip}
			rows={tab.pointsByStart}
			format={points}
		/>
		<DivergingPanel
			title={copy.footballAnalytics.team.offensiveEpa.title}
			tip={copy.footballAnalytics.team.offensiveEpa.tip}
			bars={tab.offenseByPlayer}
			lowerIsBetter={false}
		/>
		<DivergingPanel
			title={copy.footballAnalytics.team.coverageEpa.title}
			tip={copy.footballAnalytics.team.coverageEpa.tip}
			bars={tab.coverageByPlayer}
			lowerIsBetter
		/>
		<PairedPanel
			title={copy.footballAnalytics.team.successByDown.title}
			tip={copy.footballAnalytics.team.successByDown.tip}
			rows={tab.successByDown}
			format={pct}
		/>
		<SackPanel bars={tab.sacksByPlayer} />
		<UnitTable rows={tab.units} />
	</>
);

export const TeamTab = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: TeamTabData;
}) =>
	data.tracked ? (
		<TrackedTeam data={data} tab={tab} />
	) : (
		<BoxScoreTeam data={data} tab={tab} />
	);
