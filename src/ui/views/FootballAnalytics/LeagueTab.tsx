import { signed } from "@fne/kernel";
import type {
	AnalyticsMetric,
	FootballAnalytics,
	LeagueRow,
	LeagueTabData,
} from "@fne/football";
import {
	BarList,
	Table,
	DivergingBar,
	Panel,
	type Column,
	type Span,
} from "@fne/ui";
import { Scatter, type ScatterPoint } from "@fne/ui";
import { epa, fmt, teamUrl } from "./format.ts";
import { useSort } from "./useSort.ts";
import { copy, fill } from "../../copy.ts";

type Side = "offense" | "defense";
type Read = (row: LeagueRow) => number;
type AxisSpec = { label: string; read: Read; key: string; invert?: boolean };

const BIG_HEIGHT = 460;
const BIG_SPAN = 12;
const SMALL_HEIGHT = 300;

const metricOf = (league: LeagueTabData, key: string) =>
	league.metrics.find((m) => m.key === key)!;

const middle = (values: number[]) => {
	const sorted = values.toSorted((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? sorted[mid]!
		: (sorted[mid - 1]! + sorted[mid]!) / 2;
};

const netOf = (key: string) => (row: LeagueRow) =>
	row.offense[key]! - row.defense[key]!;

const toPoint = (
	data: FootballAnalytics,
	row: LeagueRow,
	x: Read,
	y: Read,
): ScatterPoint => ({
	id: row.team.tid,
	name: `${row.team.region} ${row.team.name}`,
	tag: row.team.abbrev,
	x: x(row),
	y: y(row),
	subject: row.team.tid === data.team.tid,
	mine: row.team.tid === data.userTid,
	href: teamUrl("team", row.team, data.season),
});

const axis = (league: LeagueTabData, spec: AxisSpec) => {
	const metric = metricOf(league, spec.key);
	return {
		label: spec.label,
		format: (v: number) => fmt(v, metric.format, metric.key),
		median: middle(league.rows.map(spec.read)),
		invert: spec.invert,
	};
};

const TeamScatter = ({
	data,
	league,
	title,
	tip,
	x,
	y,
	span,
	height,
}: {
	data: FootballAnalytics;
	league: LeagueTabData;
	title: string;
	tip: string;
	x: AxisSpec;
	y: AxisSpec;
	span: Span;
	height: number;
}) => (
	<Panel
		span={span}
		title={title}
		tip={tip}
		meta={
			span === BIG_SPAN ? copy.footballAnalytics.league.openTeam : undefined
		}
	>
		<Scatter
			label={title}
			height={height}
			labelAll={span === BIG_SPAN}
			points={league.rows.map((row) => toPoint(data, row, x.read, y.read))}
			x={axis(league, x)}
			y={axis(league, y)}
		/>
	</Panel>
);

const side =
	(s: Side, key: string): Read =>
	(row) =>
		row[s][key]!;

const NetRanking = ({
	data,
	league,
	mode,
}: {
	data: FootballAnalytics;
	league: LeagueTabData;
	mode: Mode;
}) => {
	const net = netOf(mode.netKey);
	const rows = league.rows.toSorted((a, b) => net(b) - net(a));
	const max = Math.max(0.0001, ...rows.map((row) => Math.abs(net(row))));
	return (
		<Panel span={4} title={mode.net.label} tip={mode.net.tip}>
			<BarList
				label={mode.netListLabel}
				rows={rows.map((row) => ({
					key: String(row.team.tid),
					label: (
						<a href={teamUrl("team", row.team, data.season)}>
							{row.team.region}
						</a>
					),
					subject: row.team.tid === data.team.tid,
					bar: (
						<DivergingBar
							value={net(row)}
							max={max}
							tone={row.team.tid === data.team.tid ? "accent" : "grey"}
						/>
					),
					value: mode.netFormat(net(row)),
				}))}
			/>
		</Panel>
	);
};

type ColumnSpec = [Side, string, string];

type Mode = {
	scatters: ScatterSpec[];
	columns: ColumnSpec[];
	netKey: string;
	net: { label: string; tip: string };
	netListLabel: string;
	netFormat: (v: number) => string;
};

type TableColumn = {
	key: string;
	label: string;
	read: Read;
	metric: AnalyticsMetric;
};

const tableColumns = (league: LeagueTabData, mode: Mode): TableColumn[] => {
	const m = (key: string) => metricOf(league, key);
	const off = (key: string, label: string) => ({
		key: `o_${key}`,
		label,
		read: side("offense", key),
		metric: m(key),
	});
	const def = (key: string, label: string) => ({
		key: `d_${key}`,
		label,
		read: side("defense", key),
		metric: m(key),
	});
	return mode.columns.map(([s, key, label]) =>
		s === "offense" ? off(key, label) : def(key, label),
	);
};

const TRACKED_COLUMNS: ColumnSpec[] = [
	["offense", "epaPlay", copy.footballAnalytics.league.columns.epa],
	["defense", "epaPlay", copy.footballAnalytics.league.allowed],
	["offense", "success", copy.footballAnalytics.league.columns.success],
	["defense", "success", copy.footballAnalytics.league.allowed],
	["offense", "explosive", copy.footballAnalytics.league.columns.explosive],
	["defense", "explosive", copy.footballAnalytics.league.allowed],
	[
		"offense",
		"pointsPerDrive",
		copy.footballAnalytics.league.columns.pointsPerDrive,
	],
	["defense", "pointsPerDrive", copy.footballAnalytics.league.allowed],
	[
		"offense",
		"dropbackRate",
		copy.footballAnalytics.league.columns.dropbackRate,
	],
	["offense", "goRate", copy.footballAnalytics.league.columns.goRate],
];

const TeamTable = ({
	data,
	league,
	mode,
}: {
	data: FootballAnalytics;
	league: LeagueTabData;
	mode: Mode;
}) => {
	const cols = tableColumns(league, mode);
	const sort = useSort(`o_${mode.netKey}`);
	const active = cols.find((c) => c.key === sort.key) ?? cols[0]!;
	const sign = sort.dir === "desc" ? -1 : 1;
	const rows = league.rows.toSorted(
		(a, b) => sign * (active.read(a) - active.read(b)),
	);
	const columns: Column<LeagueRow>[] = [
		{
			key: "team",
			label: copy.terms.team.label,
			align: "left",
			cell: (row) => (
				<a href={teamUrl("team", row.team, data.season)}>{row.team.region}</a>
			),
		},
		...cols.map((c) => ({
			key: c.key,
			label: c.label,
			tip: c.key.startsWith("d_")
				? fill(copy.footballAnalytics.league.allowedSuffix, {
						label: c.metric.label,
					})
				: c.metric.label,
			sortable: true,
			cell: (row: LeagueRow) => fmt(c.read(row), c.metric.format, c.metric.key),
		})),
	];
	return (
		<Panel span={8} title={copy.terms.teams.label} flush>
			<Table
				rows={rows}
				rowKey={(row) => row.team.tid}
				columns={columns}
				sort={sort}
				isSubject={(row) => row.team.tid === data.team.tid}
				dense
			/>
		</Panel>
	);
};

type ScatterSpec = {
	title: string;
	tip: string;
	x: AxisSpec;
	y: AxisSpec;
	span: Span;
	height: number;
};

const TRACKED_SCATTERS: ScatterSpec[] = [
	{
		span: 12,
		height: BIG_HEIGHT,
		title: copy.footballAnalytics.league.scatters.offenseDefense.title,
		tip: copy.footballAnalytics.league.scatters.offenseDefense.tip,
		x: {
			label: copy.footballAnalytics.league.scatters.offenseDefense.x,
			key: "epaPlay",
			read: side("offense", "epaPlay"),
		},
		y: {
			label: copy.footballAnalytics.league.scatters.offenseDefense.y,
			key: "epaPlay",
			read: side("defense", "epaPlay"),
			invert: true,
		},
	},
	{
		span: 4,
		height: SMALL_HEIGHT,
		title: copy.footballAnalytics.league.scatters.offensePlayTypes.title,
		tip: copy.footballAnalytics.league.scatters.offensePlayTypes.tip,
		x: {
			label: copy.footballAnalytics.league.scatters.offensePlayTypes.x,
			key: "epaDropback",
			read: side("offense", "epaDropback"),
		},
		y: {
			label: copy.footballAnalytics.league.scatters.offensePlayTypes.y,
			key: "epaRun",
			read: side("offense", "epaRun"),
		},
	},
	{
		span: 4,
		height: SMALL_HEIGHT,
		title: copy.footballAnalytics.league.scatters.defensePlayTypes.title,
		tip: copy.footballAnalytics.league.scatters.defensePlayTypes.tip,
		x: {
			label: copy.footballAnalytics.league.scatters.defensePlayTypes.x,
			key: "epaDropback",
			read: side("defense", "epaDropback"),
			invert: true,
		},
		y: {
			label: copy.footballAnalytics.league.scatters.defensePlayTypes.y,
			key: "epaRun",
			read: side("defense", "epaRun"),
			invert: true,
		},
	},
	{
		span: 4,
		height: SMALL_HEIGHT,
		title: copy.footballAnalytics.league.scatters.playCalling.title,
		tip: copy.footballAnalytics.league.scatters.playCalling.tip,
		x: {
			label: copy.footballAnalytics.league.scatters.playCalling.x,
			key: "dropbackRate",
			read: side("offense", "dropbackRate"),
		},
		y: {
			label: copy.footballAnalytics.league.scatters.playCalling.y,
			key: "goRate",
			read: side("offense", "goRate"),
		},
	},
];

const sideBySide = (
	key: string,
	text: { title: string; tip: string; x: string; y: string },
	invert: boolean,
): ScatterSpec => ({
	span: 4,
	height: SMALL_HEIGHT,
	title: text.title,
	tip: text.tip,
	x: { label: text.x, key, read: side("offense", key) },
	y: { label: text.y, key, read: side("defense", key), invert },
});

const box = copy.footballAnalytics.league.boxScatters;

// Box score seasons compare teams on yardage and scoring, each offense against what its defense allowed
const BOX_SCATTERS: ScatterSpec[] = [
	{
		...sideBySide("ydsPerPlay", box.offenseDefense, true),
		span: 12,
		height: BIG_HEIGHT,
	},
	sideBySide("netYdsPerPass", box.passing, true),
	sideBySide("ydsPerRush", box.rushing, true),
	sideBySide("pointsPerDrive", box.scoring, true),
];

const columnLabel = copy.footballAnalytics.league.columns;
const allowed = copy.footballAnalytics.league.allowed;

const BOX_COLUMNS: ColumnSpec[] = [
	["offense", "ydsPerPlay", columnLabel.yardsPerPlay],
	["defense", "ydsPerPlay", allowed],
	["offense", "netYdsPerPass", columnLabel.netYdsPerPass],
	["defense", "netYdsPerPass", allowed],
	["offense", "ydsPerRush", columnLabel.ydsPerRush],
	["defense", "ydsPerRush", allowed],
	["offense", "pointsPerDrive", columnLabel.pointsPerDrive],
	["defense", "pointsPerDrive", allowed],
	["offense", "classicSackRate", columnLabel.sackRate],
	["offense", "turnoversPerDrive", columnLabel.turnovers],
];

const MODES: Record<"tracked" | "box", Mode> = {
	tracked: {
		scatters: TRACKED_SCATTERS,
		columns: TRACKED_COLUMNS,
		netKey: "epaPlay",
		net: copy.terms.netEpa,
		netListLabel: copy.footballAnalytics.league.netEpaLabel,
		netFormat: epa,
	},
	box: {
		scatters: BOX_SCATTERS,
		columns: BOX_COLUMNS,
		netKey: "ydsPerPlay",
		net: copy.footballAnalytics.league.netYards,
		netListLabel: copy.footballAnalytics.league.netYardsLabel,
		netFormat: (v) => signed(v, 1),
	},
};

export const LeagueTab = ({
	data,
	league,
}: {
	data: FootballAnalytics;
	league: LeagueTabData;
}) => {
	const mode = MODES[data.tracked ? "tracked" : "box"];
	return (
		<>
			{mode.scatters.map((spec) => (
				<TeamScatter key={spec.title} data={data} league={league} {...spec} />
			))}
			<NetRanking data={data} league={league} mode={mode} />
			<TeamTable data={data} league={league} mode={mode} />
		</>
	);
};
