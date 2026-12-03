import {
	type AnalyticsMetric,
	type CompareTabData,
	type DepthRow,
	type FootballAnalytics,
	type PlayerRow,
	MAX_COMPARED,
} from "@fne/football";
import {
	Cluster,
	Table,
	Panel,
	PercentileTrack,
	Segmented,
	Select,
	TextButton,
	type Column,
	type Span,
} from "@fne/ui";
import { Distribution } from "@fne/ui";
import { Lines } from "@fne/ui";
import { Scatter } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { detailUrl, fmt, shortName } from "./format.ts";
import { playerUrl } from "../../util/links.ts";
import { copy, fill } from "../../copy.ts";

type Props = { data: FootballAnalytics; tab: CompareTabData };

const DIST_HEIGHT = 160;
const WEEK_HEIGHT = 280;
const CAP_HEIGHT = 400;
const THOUSANDS = 1000;
const CAP_DIGITS = 1;
const SPAN_FOR: Record<number, Span> = { 1: 12, 2: 6, 3: 4, 4: 3 };

const metricOf = (tab: CompareTabData, key: string) =>
	tab.metrics.find((m) => m.key === key)!;
const show = (m: AnalyticsMetric, v: number) => fmt(v, m.format, m.key);
const rowOf = (tab: CompareTabData, pid: number) =>
	tab.rows.find((r) => r.pid === pid)!;
const chosen = (tab: CompareTabData) =>
	tab.selected.map((pid) => rowOf(tab, pid));
const cap = (amount: number | undefined) =>
	amount === undefined
		? ""
		: helpers.formatCurrency(amount / THOUSANDS, "M", CAP_DIGITS);

const go = (data: FootballAnalytics, group: string, pids: number[]) =>
	realtimeUpdate(
		[],
		pids.length > 0
			? detailUrl("compare", data.team, data.season, group, pids.join("-"))
			: detailUrl("compare", data.team, data.season, group),
	);

const middle = (values: number[]) => {
	const sorted = values.toSorted((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	if (sorted.length === 0) {
		return 0;
	}
	return sorted.length % 2 === 1
		? sorted[mid]!
		: (sorted[mid - 1]! + sorted[mid]!) / 2;
};

const AddPlayer = ({ data, tab }: Props) => {
	const options = tab.rows
		.filter((r) => !tab.selected.includes(r.pid))
		.toSorted((a, b) => a.name.localeCompare(b.name));
	return (
		<Select
			aria-label={copy.footballAnalytics.compare.addPlayer}
			value=""
			disabled={tab.selected.length >= MAX_COMPARED}
			onChange={(e) =>
				go(data, tab.group, [...tab.selected, Number(e.target.value)])
			}
		>
			<option value="">{copy.footballAnalytics.compare.addPlayer}</option>
			{options.map((r) => (
				<option key={r.pid} value={r.pid}>
					{fill(copy.footballAnalytics.compare.playerOption, {
						name: r.name,
						pos: r.pos,
						abbrev: r.abbrev,
					})}
				</option>
			))}
		</Select>
	);
};

const Picker = ({ data, tab }: Props) => (
	<Panel span={12}>
		<Cluster spread>
			<Segmented
				label={copy.footballAnalytics.positionGroup}
				items={tab.groups}
				value={tab.group}
				onChange={(group) => go(data, group, [])}
			/>
			<AddPlayer data={data} tab={tab} />
		</Cluster>
	</Panel>
);

const playerColumns = (
	data: FootballAnalytics,
	tab: CompareTabData,
): Column<PlayerRow>[] => [
	{
		key: "name",
		label: copy.terms.player.label,
		align: "left",
		cell: (r) => <a href={playerUrl(r.pid)}>{r.name}</a>,
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (r) => r.pos,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (r) => r.abbrev,
	},
	{ key: "age", label: copy.terms.age.label, cell: (r) => r.age },
	{
		key: "cap",
		label: copy.footballAnalytics.capHit,
		cell: (r) => cap(r.capHit),
	},
	{ key: "volume", label: tab.volumeLabel, cell: (r) => r.volume },
	{
		key: "remove",
		label: "",
		cell: (r) =>
			tab.selected.length > 1 ? (
				<TextButton
					onClick={() =>
						go(
							data,
							tab.group,
							tab.selected.filter((pid) => pid !== r.pid),
						)
					}
				>
					{copy.footballAnalytics.compare.remove}
				</TextButton>
			) : null,
	},
];

const Players = ({ data, tab }: Props) => (
	<Panel span={12} title={copy.terms.players.label} flush>
		<Table
			rows={chosen(tab)}
			rowKey={(r) => r.pid}
			columns={playerColumns(data, tab)}
		/>
	</Panel>
);

const bestOf = (tab: CompareTabData, m: AnalyticsMetric) => {
	const values = chosen(tab).map((r) => r.values[m.key]!);
	return m.lowerIsBetter ? Math.min(...values) : Math.max(...values);
};

type MetricLine = { metric: AnalyticsMetric };

const sideColumns = (tab: CompareTabData): Column<MetricLine>[] => [
	{
		key: "metric",
		label: copy.footballAnalytics.compare.sideBySide.metric,
		align: "left",
		cell: (row) => row.metric.label,
	},
	...chosen(tab).flatMap((r): Column<MetricLine>[] => [
		{
			key: `v${r.pid}`,
			label: shortName(r.name),
			cell: (row) => {
				const v = r.values[row.metric.key]!;
				const text = show(row.metric, v);
				const ranked = !tab.context.includes(row.metric.key);
				return ranked &&
					tab.selected.length > 1 &&
					v === bestOf(tab, row.metric) ? (
					<strong>{text}</strong>
				) : (
					text
				);
			},
		},
		{
			key: `p${r.pid}`,
			label: copy.footballAnalytics.compare.sideBySide.pct,
			tip: copy.footballAnalytics.compare.sideBySide.pctTip,
			align: "left",
			cell: (row) =>
				tab.context.includes(row.metric.key) ? null : (
					<PercentileTrack
						percentile={tab.percentiles[r.pid]![row.metric.key]!}
					/>
				),
		},
	]),
];

const SideBySide = ({ tab }: { tab: CompareTabData }) => (
	<Panel
		span={12}
		title={copy.footballAnalytics.compare.sideBySide.title}
		meta={copy.footballAnalytics.compare.sideBySide.meta}
		flush
	>
		<Table
			rows={tab.table.map((key) => ({ metric: metricOf(tab, key) }))}
			rowKey={(row) => row.metric.key}
			columns={sideColumns(tab)}
			dense
		/>
	</Panel>
);

const Distributions = ({ tab }: { tab: CompareTabData }) => {
	const m = metricOf(tab, tab.key);
	const values = tab.rows.map((r) => r.values[m.key]!);
	return chosen(tab).map((r) => (
		<Panel
			key={r.pid}
			span={SPAN_FOR[tab.selected.length] ?? 3}
			title={shortName(r.name)}
			meta={m.label}
			tip={fill(copy.footballAnalytics.compare.distributionTip, {
				metric: m.label,
				player: r.name,
			})}
		>
			<Distribution
				values={values}
				subject={r.values[m.key]}
				subjectLabel=""
				median={middle(values)}
				format={(v) => show(m, v)}
				height={DIST_HEIGHT}
				label={fill(copy.footballAnalytics.compare.distributionLabel, {
					metric: m.label,
				})}
			/>
		</Panel>
	));
};

const weekTip = (tab: CompareTabData, m: AnalyticsMetric, i: number) =>
	fill(copy.footballAnalytics.compare.byWeek.weekTip, {
		week: tab.weeks[i]!,
		rows: tab.byWeek
			.map((s) =>
				fill(copy.footballAnalytics.compare.byWeek.playerValue, {
					name: shortName(rowOf(tab, s.pid).name),
					value:
						s.values[i] === undefined
							? copy.footballAnalytics.compare.byWeek.didNotPlay
							: show(m, s.values[i]!),
				}),
			)
			.join(", "),
	});

const ByWeek = ({ tab }: { tab: CompareTabData }) => {
	const m = metricOf(tab, tab.key);
	return (
		<Panel
			span={12}
			title={fill(copy.footballAnalytics.compare.byWeek.title, {
				metric: m.label,
			})}
			meta={copy.footballAnalytics.compare.byWeek.meta}
			tip={copy.footballAnalytics.compare.byWeek.tip}
		>
			<Lines
				height={WEEK_HEIGHT}
				label={fill(copy.footballAnalytics.compare.byWeek.title, {
					metric: m.label,
				})}
				format={(v) => show(m, v)}
				x={tab.weeks.map((w) => ({ key: w, label: String(w) }))}
				series={tab.byWeek.map((s, i) => ({
					key: String(s.pid),
					label: shortName(rowOf(tab, s.pid).name),
					tone: i === 0 ? "accent" : "muted",
					values: s.values,
				}))}
				tip={(i) => weekTip(tab, m, i)}
				focusable
			/>
		</Panel>
	);
};

const CapChart = ({ tab }: { tab: CompareTabData }) => {
	const m = metricOf(tab, tab.key);
	const rows = tab.rows.filter((r) => r.capHit !== undefined);
	return (
		<Panel
			span={12}
			title={fill(copy.footballAnalytics.compare.capChart.title, {
				metric: m.label,
			})}
			meta={copy.footballAnalytics.compare.capChart.meta}
			tip={copy.footballAnalytics.compare.capChart.tip}
		>
			<Scatter
				label={fill(copy.footballAnalytics.compare.capChart.title, {
					metric: m.label,
				})}
				height={CAP_HEIGHT}
				labelAll
				points={rows.map((r) => ({
					id: r.pid,
					name: `${r.name}, ${r.abbrev}`,
					tag: tab.selected.includes(r.pid) ? shortName(r.name) : undefined,
					x: r.capHit!,
					y: r.values[m.key]!,
					subject: r.pid === tab.selected[0],
					mine: tab.selected.includes(r.pid) && r.pid !== tab.selected[0],
					href: playerUrl(r.pid),
				}))}
				x={{
					label: copy.footballAnalytics.capHit,
					format: cap,
					median: middle(rows.map((r) => r.capHit!)),
				}}
				y={{
					label: m.label,
					format: (v) => show(m, v),
					median: middle(rows.map((r) => r.values[m.key]!)),
					invert: m.lowerIsBetter,
				}}
			/>
		</Panel>
	);
};

const pct = (v: number) => fmt(v, "pct");
const epa = (v: number) => fmt(v, "dec2", "epa");

const depthColumns = (tab: CompareTabData): Column<DepthRow>[] => [
	{
		key: "name",
		label: copy.terms.player.label,
		align: "left",
		cell: (d) => shortName(rowOf(tab, d.pid).name),
	},
	...(tab.depth?.[0]?.buckets ?? []).flatMap((b, i): Column<DepthRow>[] => [
		{
			key: `a${b.key}`,
			label: copy.footballAnalytics.compare.depth.att,
			tip: b.label,
			cell: (d) => d.buckets[i]!.att,
		},
		{
			key: `c${b.key}`,
			label: copy.footballAnalytics.compare.depth.cmpPct,
			tip: fill(copy.footballAnalytics.compare.depth.cmpPctTip, {
				bucket: b.label.toLowerCase(),
			}),
			cell: (d) => pct(d.buckets[i]!.cmpPct),
		},
		{
			key: `e${b.key}`,
			label: copy.footballAnalytics.compare.depth.epaAtt,
			tip: fill(copy.footballAnalytics.compare.depth.epaAttTip, {
				bucket: b.label.toLowerCase(),
			}),
			cell: (d) => epa(d.buckets[i]!.epa),
		},
	]),
	{
		key: "q4",
		label: copy.footballAnalytics.compare.depth.q4,
		tip: copy.footballAnalytics.compare.depth.q4Tip,
		cell: (d) => epa(d.q4Epa),
	},
];

const Depth = ({ tab }: { tab: CompareTabData }) =>
	tab.depth ? (
		<Panel
			span={12}
			title={copy.footballAnalytics.compare.depth.title}
			meta={copy.footballAnalytics.compare.depth.meta}
			flush
		>
			<Table
				rows={tab.depth}
				rowKey={(d) => d.pid}
				columns={depthColumns(tab)}
				dense
			/>
		</Panel>
	) : null;

export const CompareTab = ({
	data,
	compare,
}: {
	data: FootballAnalytics;
	compare: CompareTabData;
}) => (
	<>
		<Picker data={data} tab={compare} />
		{compare.selected.length > 0 ? (
			<>
				<Players data={data} tab={compare} />
				<SideBySide tab={compare} />
				<Distributions tab={compare} />
				<ByWeek tab={compare} />
				<Depth tab={compare} />
				<CapChart tab={compare} />
			</>
		) : null}
	</>
);
