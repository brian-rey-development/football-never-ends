import type {
	AnalyticsMetric,
	FootballAnalytics,
	PlayerRow,
	PlayersTabData,
} from "@fne/football";
import {
	BarList,
	Table,
	Meter,
	Panel,
	Segmented,
	usePages,
	type Column,
} from "@fne/ui";
import { Scatter } from "@fne/ui";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { detailUrl, fmt, shortName } from "./format.ts";
import { playerUrl } from "../../util/links.ts";
import { useSort } from "./useSort.ts";
import { copy, fill } from "../../copy.ts";

const SCATTER_HEIGHT = 440;
const LEADERS = 8;
const PAGE_SIZE = 50;

const metricOf = (tab: PlayersTabData, key: string) =>
	tab.metrics.find((m) => m.key === key)!;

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

const show = (m: AnalyticsMetric, v: number) => fmt(v, m.format, m.key);

const axisFor = (tab: PlayersTabData, key: string) => {
	const m = metricOf(tab, key);
	return {
		label: m.label,
		format: (v: number) => show(m, v),
		median: middle(tab.rows.map((r) => r.values[key]!)),
		invert: m.lowerIsBetter,
	};
};

const PlayerScatter = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: PlayersTabData;
}) => (
	<Panel
		span={12}
		title={fill(copy.footballAnalytics.players.scatterTitle, {
			y: metricOf(tab, tab.y).label,
			x: metricOf(tab, tab.x).label.toLowerCase(),
		})}
		meta={fill(copy.footballAnalytics.players.scatterMeta, {
			n: tab.rows.length,
		})}
		tip={fill(copy.footballAnalytics.players.scatterTip, {
			volume: tab.volumeLabel.toLowerCase(),
			region: data.team.region,
		})}
	>
		<Scatter
			label={copy.footballAnalytics.players.scatterLabel}
			height={SCATTER_HEIGHT}
			labelAll
			points={tab.rows.map((row) => ({
				id: row.pid,
				name: `${row.name}, ${row.abbrev}`,
				tag: row.tid === data.team.tid ? shortName(row.name) : undefined,
				x: row.values[tab.x]!,
				y: row.values[tab.y]!,
				subject: false,
				mine: row.tid === data.team.tid,
				href: playerUrl(row.pid),
			}))}
			x={axisFor(tab, tab.x)}
			y={axisFor(tab, tab.y)}
		/>
	</Panel>
);

const domainOf = (values: number[]): [number, number] => [
	Math.min(0, ...values),
	Math.max(0.0001, ...values),
];

const Leaders = ({
	data,
	tab,
	metric,
}: {
	data: FootballAnalytics;
	tab: PlayersTabData;
	metric: AnalyticsMetric;
}) => {
	const sign = metric.lowerIsBetter ? 1 : -1;
	const rows = tab.rows
		.toSorted((a, b) => sign * (a.values[metric.key]! - b.values[metric.key]!))
		.slice(0, LEADERS);
	const domain = domainOf(tab.rows.map((r) => r.values[metric.key]!));
	return (
		<Panel
			span={6}
			title={metric.label}
			meta={
				metric.lowerIsBetter
					? copy.footballAnalytics.players.lowestFirst
					: undefined
			}
		>
			<BarList
				label={metric.label}
				rows={rows.map((row) => ({
					key: String(row.pid),
					label: <a href={playerUrl(row.pid)}>{shortName(row.name)}</a>,
					note: row.abbrev,
					subject: row.tid === data.team.tid,
					bar: (
						<Meter
							value={row.values[metric.key]! - domain[0]}
							domain={[0, domain[1] - domain[0]]}
							tone={row.tid === data.team.tid ? "accent" : "grey"}
						/>
					),
					value: show(metric, row.values[metric.key]!),
				}))}
			/>
		</Panel>
	);
};

const tableColumns = (tab: PlayersTabData): Column<PlayerRow>[] => [
	{
		key: "name",
		label: copy.terms.player.label,
		align: "left",
		cell: (row) => <a href={playerUrl(row.pid)}>{row.name}</a>,
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (row) => row.pos,
	},
	{
		key: "abbrev",
		label: copy.terms.team.label,
		align: "left",
		cell: (row) => row.abbrev,
	},
	{
		key: "volume",
		label: tab.volumeLabel,
		sortable: true,
		cell: (row) => row.volume,
	},
	...tab.table.map((key) => {
		const m = metricOf(tab, key);
		return {
			key,
			label: m.short,
			tip: m.label,
			sortable: true,
			cell: (row: PlayerRow) => show(m, row.values[key]!),
		};
	}),
];

const valueFor = (row: PlayerRow, key: string) =>
	key === "volume" ? row.volume : row.values[key]!;

const PlayerTable = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: PlayersTabData;
}) => {
	const sort = useSort(tab.table[0]!);
	const sign = sort.dir === "desc" ? -1 : 1;
	const rows = tab.rows.toSorted(
		(a, b) => sign * (valueFor(a, sort.key) - valueFor(b, sort.key)),
	);
	const { shown, pager } = usePages(
		rows,
		PAGE_SIZE,
		`${data.team.tid}-${data.season}`,
	);
	return (
		<Panel
			span={12}
			title={copy.footballAnalytics.players.qualifiedPlayers}
			flush
		>
			<Table
				rows={shown}
				rowKey={(row) => row.pid}
				columns={tableColumns(tab)}
				sort={sort}
				isSubject={(row) => row.tid === data.team.tid}
				dense
			/>
			{pager}
		</Panel>
	);
};

const GroupPicker = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: PlayersTabData;
}) => (
	<Panel span={12}>
		<Segmented
			label={copy.footballAnalytics.positionGroup}
			items={tab.groups}
			value={tab.group}
			onChange={(group) =>
				realtimeUpdate([], detailUrl("players", data.team, data.season, group))
			}
		/>
	</Panel>
);

export const PlayersTab = ({
	data,
	players,
}: {
	data: FootballAnalytics;
	players: PlayersTabData;
}) => (
	<>
		<GroupPicker data={data} tab={players} />
		<PlayerScatter data={data} tab={players} />
		{players.bars.map((key) => (
			<Leaders
				key={key}
				data={data}
				tab={players}
				metric={metricOf(players, key)}
			/>
		))}
		<PlayerTable key={players.group} data={data} tab={players} />
	</>
);
