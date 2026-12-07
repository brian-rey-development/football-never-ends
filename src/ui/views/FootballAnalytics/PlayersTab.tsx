import type {
	AnalyticsMetric,
	FootballAnalytics,
	PlayerRow,
	PlayersTabData,
} from "@fne/football";
import {
	FilterBar,
	Key,
	KeyItem,
	Panel,
	Scatter,
	Segmented,
	Text,
	type Column,
} from "@fne/ui";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { playerUrl } from "../../util/links.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { detailUrl, fmt, metricTip, middle, shortName } from "./format.ts";
import type { TabProps } from "./parts.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.players;
const SCATTER_HEIGHT = 440;
const VOLUME = "volume";

type Props = { data: FootballAnalytics; tab: PlayersTabData };

const metricOf = (tab: PlayersTabData, key: string): AnalyticsMetric =>
	tab.metrics.find((m) => m.key === key)!;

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

const ChartKey = ({ data }: { data: FootballAnalytics }) => (
	<Key>
		<KeyItem kind="ring">
			{fill(TEXT.keyTeam, { region: data.team.region })}
		</KeyItem>
		<KeyItem kind="dot">{TEXT.keyOthers}</KeyItem>
		<KeyItem kind="dashed">{copy.footballAnalytics.league.median}</KeyItem>
	</Key>
);

const PlayerScatter = ({ data, tab }: Props) => (
	<Panel
		title={fill(TEXT.scatterTitle, {
			y: metricOf(tab, tab.y).label,
			x: metricOf(tab, tab.x).label.toLowerCase(),
		})}
		sub={fill(TEXT.scatterMeta, { n: tab.rows.length })}
		tip={fill(TEXT.scatterTip, {
			volume: tab.volumeLabel.toLowerCase(),
			region: data.team.region,
		})}
		actions={<ChartKey data={data} />}
	>
		<Scatter
			label={TEXT.scatterLabel}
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

const PlayerCell = ({ row }: { row: PlayerRow }) => (
	<>
		<a href={playerUrl(row.pid)}>{row.name}</a>
		<Text tone="sub">{`${row.pos}, ${row.abbrev}`}</Text>
	</>
);

// The table's measures and the ones the leaders were ranked on, each once
const shownKeys = (tab: PlayersTabData) => [
	...new Set([...tab.table, ...tab.bars]),
];

const metricColumn = (m: AnalyticsMetric): Column<PlayerRow> => ({
	key: m.key,
	label: m.short,
	name: m.label,
	tip: metricTip(m.key) ?? m.label,
	ascendingFirst: m.lowerIsBetter,
	sortValue: (row) => row.values[m.key],
	cell: (row) => show(m, row.values[m.key]!),
});

const columns = (tab: PlayersTabData): Column<PlayerRow>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.name,
		cell: (row) => <PlayerCell row={row} />,
	},
	{
		key: VOLUME,
		label: tab.volumeLabel,
		sortValue: (row) => row.volume,
		cell: (row) => row.volume,
	},
	...shownKeys(tab).map((key) => metricColumn(metricOf(tab, key))),
];

const averageOf =
	(tab: PlayersTabData) => (col: Column<PlayerRow>, mean: number) => {
		const m = tab.metrics.find((metric) => metric.key === col.key);
		return m ? show(m, mean) : mean.toFixed(0);
	};

const useTable = ({ data, tab }: Props) => {
	const search = useNameSearch(
		tab.rows,
		(row) => row.name,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: `analytics-players-${tab.group}`,
		columns: withLeagueAverage(columns(tab), tab.rows, averageOf(tab)),
		rows: search.rows,
		rowKey: (row) => row.pid,
		isSubject: (row) => row.tid === data.team.tid,
		initialSort: { key: tab.table[0] ?? VOLUME, dir: "desc" },
		resetKey: search.query,
		rank: true,
	});
	return { search, table };
};

// Every qualified player of one position group, plotted on its two defining measures, then the full table sorted by any of them
export const PlayersTab = ({ data, tab, frame }: TabProps<PlayersTabData>) => {
	const { search, table } = useTable({ data, tab });
	return frame({
		controls: (
			<FilterBar search={search.search}>
				<Segmented
					label={copy.footballAnalytics.positionGroup}
					items={tab.groups}
					value={tab.group}
					onChange={(group) =>
						void realtimeUpdate(
							[],
							detailUrl("players", data.team, data.season, group),
						)
					}
				/>
			</FilterBar>
		),
		chart: <PlayerScatter data={data} tab={tab} />,
		body: (
			<Panel
				title={TEXT.qualifiedPlayers}
				sub={fill(TEXT.count, { count: search.rows.length })}
				flush
			>
				{table.body}
			</Panel>
		),
	});
};
