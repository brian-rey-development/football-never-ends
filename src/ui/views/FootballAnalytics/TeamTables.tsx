import type { PairedRow, PlayerBar, UnitRow } from "@fne/football";
import { Panel, PercentileTrack, Table, Text, Tip, type Column } from "@fne/ui";
import { playerUrl } from "../../util/links.ts";
import { fmt, metricTip, rankText } from "./format.ts";
import { copy } from "../../copy.ts";

type Side = "offense" | "defense";

const TEXT = copy.footballAnalytics.team;

const MetricName = ({ row }: { row: UnitRow }) => {
	const tip = metricTip(row.metric.key);
	return tip ? <Tip tip={tip}>{row.metric.label}</Tip> : row.metric.label;
};

const unitColumns = (side: Side): Column<UnitRow>[] => [
	{
		key: `${side}Value`,
		label: side === "offense" ? TEXT.offense : TEXT.units.defenseAllowed,
		tip: side === "defense" ? TEXT.defenseTip : undefined,
		cell: (row) => fmt(row[side].value, row.metric.format, row.metric.key),
	},
	{
		key: `${side}Rank`,
		label: TEXT.units.rank,
		cell: (row) => rankText(row[side].rank),
	},
	{
		key: `${side}Pctl`,
		label: TEXT.units.pct,
		tip: TEXT.units.pctTip,
		align: "left",
		cell: (row) => <PercentileTrack percentile={row[side].percentile} />,
	},
	{
		key: `${side}Median`,
		label: TEXT.units.median,
		cell: (row) => fmt(row[side].median, row.metric.format, row.metric.key),
	},
];

// Each measure once, offense beside what the defense allowed, with the rank, the percentile among all teams and the league median
export const UnitTable = ({
	rows,
	tracked,
}: {
	rows: UnitRow[];
	tracked: boolean;
}) => (
	<Panel
		title={TEXT.units.title}
		sub={tracked ? TEXT.percentileMeta : TEXT.boxPercentileMeta}
		flush
	>
		<Table
			rowKey={(row) => row.metric.key}
			rows={rows}
			dense
			columns={[
				{
					key: "metric",
					label: TEXT.units.metric,
					align: "left",
					fill: true,
					cell: (row) => <MetricName row={row} />,
				},
				...unitColumns("offense"),
				...unitColumns("defense"),
			]}
		/>
	</Panel>
);

const pairedColumns = (
	lead: string,
	format: (v: number) => string,
): Column<PairedRow>[] => [
	{
		key: "label",
		label: lead,
		align: "left",
		fill: true,
		cell: (row) => row.label,
	},
	{ key: "o", label: TEXT.offense, cell: (row) => format(row.offense) },
	{
		key: "om",
		label: TEXT.units.median,
		cell: (row) => format(row.offenseMedian),
	},
	{ key: "d", label: TEXT.defense, cell: (row) => format(row.defense) },
	{
		key: "dm",
		label: TEXT.units.median,
		cell: (row) => format(row.defenseMedian),
	},
];

export const PairedTable = ({
	title,
	tip,
	lead,
	rows,
	format,
}: {
	title: string;
	tip: string;
	lead: string;
	rows: PairedRow[];
	format: (v: number) => string;
}) => (
	<Panel span={4} title={title} tip={tip} flush>
		<Table
			rowKey={(row) => row.key}
			rows={rows}
			columns={pairedColumns(lead, format)}
			dense
		/>
	</Panel>
);

const PlayerCell = ({ bar }: { bar: PlayerBar }) => (
	<>
		<a href={playerUrl(bar.pid)}>{bar.name}</a>
		<Text tone="sub">{`${bar.pos}, ${bar.note}`}</Text>
	</>
);

type PlayerTableProps = {
	title: string;
	tip?: string;
	sub?: string;
	value: { label: string; tip?: string };
	bars: PlayerBar[];
	format: (v: number) => string;
	// Whether a positive value is good, so a figure reads better or worse; left out for a count such as sacks
	goodIfPositive?: boolean;
};

const valueTone = (value: number, goodIfPositive: boolean | undefined) => {
	if (goodIfPositive === undefined || value === 0) {
		return undefined;
	}
	return value > 0 === goodIfPositive ? "better" : "worse";
};

export const PlayerTable = (props: PlayerTableProps) => (
	<Panel span={4} title={props.title} tip={props.tip} sub={props.sub} flush>
		<Table
			rowKey={(bar) => bar.pid}
			rows={props.bars}
			dense
			columns={[
				{
					key: "player",
					label: copy.terms.player.label,
					align: "left",
					fill: true,
					cell: (bar) => <PlayerCell bar={bar} />,
				},
				{
					key: "value",
					label: props.value.label,
					tip: props.value.tip,
					cell: (bar) => (
						<Text tone={valueTone(bar.value, props.goodIfPositive)}>
							{props.format(bar.value)}
						</Text>
					),
				},
			]}
		/>
	</Panel>
);
