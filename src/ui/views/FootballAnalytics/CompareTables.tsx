import type {
	AnalyticsMetric,
	CompareTabData,
	DepthRow,
	PlayerRow,
} from "@fne/football";
import {
	Panel,
	PercentileTrack,
	Table,
	TextButton,
	Tip,
	type Column,
} from "@fne/ui";
import { playerUrl } from "../../util/links.ts";
import {
	cap,
	chosen,
	go,
	metricOf,
	rowOf,
	show,
	type CompareProps,
} from "./compareModel.ts";
import { fmt, metricTip, shortName } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.compare;

const RemoveButton = ({ data, tab, row }: CompareProps & { row: PlayerRow }) =>
	tab.selected.length > 1 ? (
		<TextButton
			onClick={() =>
				go(
					data,
					tab.group,
					tab.selected.filter((pid) => pid !== row.pid),
				)
			}
		>
			{TEXT.remove}
		</TextButton>
	) : null;

const playerColumns = ({ data, tab }: CompareProps): Column<PlayerRow>[] => [
	{
		key: "name",
		label: copy.terms.player.label,
		align: "left",
		fill: true,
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
		cell: (r) => <RemoveButton data={data} tab={tab} row={r} />,
	},
];

export const ComparedPlayers = (props: CompareProps) => (
	<Panel title={copy.terms.players.label} flush>
		<Table
			rows={chosen(props.tab)}
			rowKey={(r) => r.pid}
			columns={playerColumns(props)}
			dense
		/>
	</Panel>
);

const bestOf = (tab: CompareTabData, m: AnalyticsMetric) => {
	const values = chosen(tab).map((r) => r.values[m.key]!);
	return m.lowerIsBetter ? Math.min(...values) : Math.max(...values);
};

type MetricLine = { metric: AnalyticsMetric };

const ValueCell = ({
	tab,
	row,
	metric,
}: {
	tab: CompareTabData;
	row: PlayerRow;
	metric: AnalyticsMetric;
}) => {
	const v = row.values[metric.key]!;
	const text = show(metric, v);
	const ranked = !tab.context.includes(metric.key);
	const best = ranked && tab.selected.length > 1 && v === bestOf(tab, metric);
	return best ? <strong>{text}</strong> : text;
};

const playerPair = (
	tab: CompareTabData,
	r: PlayerRow,
): Column<MetricLine>[] => [
	{
		key: `v${r.pid}`,
		label: shortName(r.name),
		cell: (line) => <ValueCell tab={tab} row={r} metric={line.metric} />,
	},
	{
		key: `p${r.pid}`,
		label: TEXT.sideBySide.pct,
		tip: TEXT.sideBySide.pctTip,
		align: "left",
		cell: (line) =>
			tab.context.includes(line.metric.key) ? null : (
				<PercentileTrack
					percentile={tab.percentiles[r.pid]![line.metric.key]!}
				/>
			),
	},
];

const MetricName = ({ metric }: { metric: AnalyticsMetric }) => {
	const tip = metricTip(metric.key);
	return tip ? <Tip tip={tip}>{metric.label}</Tip> : metric.label;
};

// Each measure on its own row with every compared player beside it, the best value in bold and each player's percentile at the position
export const SideBySide = ({ tab }: { tab: CompareTabData }) => (
	<Panel title={TEXT.sideBySide.title} sub={TEXT.sideBySide.meta} flush>
		<Table
			rows={tab.table.map((key) => ({ metric: metricOf(tab, key) }))}
			rowKey={(line) => line.metric.key}
			columns={[
				{
					key: "metric",
					label: TEXT.sideBySide.metric,
					align: "left",
					fill: true,
					cell: (line) => <MetricName metric={line.metric} />,
				},
				...chosen(tab).flatMap((r) => playerPair(tab, r)),
			]}
			dense
		/>
	</Panel>
);

const pct = (v: number) => fmt(v, "pct");
const epa = (v: number) => fmt(v, "dec2", "epa");
const D = TEXT.depth;

const bucketColumns = (tab: CompareTabData): Column<DepthRow>[] =>
	(tab.depth?.[0]?.buckets ?? []).flatMap((b, i): Column<DepthRow>[] => [
		{
			key: `a${b.key}`,
			label: D.att,
			tip: b.label,
			cell: (d) => d.buckets[i]!.att,
		},
		{
			key: `c${b.key}`,
			label: D.cmpPct,
			tip: fill(D.cmpPctTip, { bucket: b.label.toLowerCase() }),
			cell: (d) => pct(d.buckets[i]!.cmpPct),
		},
		{
			key: `e${b.key}`,
			label: D.epaAtt,
			tip: fill(D.epaAttTip, { bucket: b.label.toLowerCase() }),
			cell: (d) => epa(d.buckets[i]!.epa),
		},
	]);

export const PassingSplits = ({ tab }: { tab: CompareTabData }) =>
	tab.depth ? (
		<Panel title={D.title} sub={D.meta} flush>
			<Table
				rows={tab.depth}
				rowKey={(d) => d.pid}
				columns={[
					{
						key: "name",
						label: copy.terms.player.label,
						align: "left",
						fill: true,
						cell: (d) => shortName(rowOf(tab, d.pid).name),
					},
					...bucketColumns(tab),
					{ key: "q4", label: D.q4, tip: D.q4Tip, cell: (d) => epa(d.q4Epa) },
				]}
				dense
			/>
		</Panel>
	) : null;
