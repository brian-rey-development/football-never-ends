import {
	AnalyticsLayout,
	Histogram,
	Key,
	KeyItem,
	Panel,
	Tip,
	summarize,
	useViewState,
	type Column,
	type Domain,
	type LayoutHeader,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLeagueTable } from "../leagueTable/useLeagueTable.tsx";

const CHART_HEIGHT = 260;
const SOURCE_ORDER = "order";

export type DistRow = {
	key: string;
	label: string;
	tip?: string;
	values: readonly number[];
	// Prints one figure the way its measure is read, so ratings can come rounded
	format: (value: number) => string;
	domain?: Domain;
	bins?: number;
	// Where the user's own team stands, drawn as a mark on the chart
	subject?: number;
};

type Measure = DistRow & {
	summary: NonNullable<ReturnType<typeof summarize>>;
};

const measuresOf = (rows: readonly DistRow[]): Measure[] =>
	rows.flatMap((row) => {
		const summary = summarize(row.values);
		return summary ? [{ ...row, summary }] : [];
	});

const range = (from: string, to: string) =>
	fill(copy.distributions.range, { from, to });

const columns = (unit: string, showExtremes: boolean): Column<Measure>[] => [
	{
		key: "measure",
		label: copy.distributions.columns.measure,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.label,
		cell: (row) => (row.tip ? <Tip tip={row.tip}>{row.label}</Tip> : row.label),
	},
	{
		key: "count",
		label: unit,
		sortValue: (row) => row.values.length,
		cell: (row) => row.values.length,
	},
	{
		key: "median",
		label: copy.distributions.columns.median,
		tip: copy.distributions.medianTip,
		sortValue: (row) => row.summary.median,
		cell: (row) => <strong>{row.format(row.summary.median)}</strong>,
	},
	{
		key: "lower",
		label: copy.distributions.columns.lower,
		tip: copy.distributions.lowerTip,
		sortValue: (row) => row.summary.q1,
		cell: (row) => row.format(row.summary.q1),
	},
	{
		key: "upper",
		label: copy.distributions.columns.upper,
		tip: copy.distributions.upperTip,
		sortValue: (row) => row.summary.q3,
		cell: (row) => row.format(row.summary.q3),
	},
	...(showExtremes
		? [
				{
					key: "extremes",
					label: copy.distributions.columns.minToMax,
					cell: (row: Measure) =>
						range(row.format(row.summary.min), row.format(row.summary.max)),
				},
			]
		: []),
];

const ChartPanel = ({
	measure,
	unit,
	subjectName,
}: {
	measure: Measure;
	unit: string;
	subjectName?: string;
}) => {
	const { summary, format } = measure;
	const subject =
		measure.subject !== undefined && subjectName
			? {
					value: measure.subject,
					label: fill(copy.distributions.subjectMark, {
						who: subjectName,
						value: format(measure.subject),
					}),
				}
			: undefined;
	return (
		<Panel
			title={measure.label}
			sub={fill(copy.distributions.sub, {
				count: measure.values.length,
				unit: unit.toLowerCase(),
			})}
			actions={
				<Key>
					<KeyItem kind="dashed">{copy.distributions.key.median}</KeyItem>
					{subject ? (
						<KeyItem kind="line" color="var(--accent)">
							{subjectName}
						</KeyItem>
					) : null}
				</Key>
			}
		>
			<Histogram
				values={measure.values}
				domain={measure.domain}
				bins={measure.bins}
				subject={subject}
				reference={{
					value: summary.median,
					label: fill(copy.distributions.medianMark, {
						value: format(summary.median),
					}),
				}}
				xTitle={measure.label}
				yTitle={unit}
				format={format}
				height={CHART_HEIGHT}
				label={fill(copy.distributions.chartAria, { measure: measure.label })}
			/>
		</Panel>
	);
};

type Props = {
	header: LayoutHeader;
	// Names the table's sort and the measure picked, so two distribution screens never share them
	name: string;
	rows: readonly DistRow[];
	// The plural of what the distribution counts, such as Players or Teams
	unit: string;
	tableTitle: string;
	// The user's team, named in the chart key. Only team measures have one
	subjectName?: string;
	// Ratings are scouted, so they leave out the single lowest and highest value
	showExtremes?: boolean;
};

// The shape of every distribution screen. The table lists each measure with its count, median, quartiles and range, and the row picked draws its histogram above the table with the median marked
export const DistributionLayout = ({
	header,
	name,
	rows,
	unit,
	tableTitle,
	subjectName,
	showExtremes = true,
}: Props) => {
	const measures = measuresOf(rows);
	const [picked, setPicked] = useViewState(`measure:${name}`, "");
	const selected = measures.find((m) => m.key === picked) ?? measures[0];
	const table = useLeagueTable({
		name,
		columns: columns(unit, showExtremes),
		rows: measures,
		rowKey: (row) => row.key,
		initialSort: { key: SOURCE_ORDER, dir: "asc" },
		selection: {
			isSelected: (row) => row.key === selected?.key,
			onSelect: (row) => setPicked(row.key),
		},
		empty: copy.distributions.empty,
	});
	return (
		<AnalyticsLayout
			header={header}
			chart={
				selected ? (
					<ChartPanel
						measure={selected}
						unit={unit}
						subjectName={subjectName}
					/>
				) : null
			}
		>
			<Panel
				title={tableTitle}
				sub={fill(copy.distributions.sub, {
					count: measures.length,
					unit: copy.distributions.measures,
				})}
				flush
			>
				{table.body}
			</Panel>
		</AnalyticsLayout>
	);
};
