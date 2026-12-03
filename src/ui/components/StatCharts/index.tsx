import { BarList, EmptyState, Grid, Meter, Panel } from "@fne/ui";
import { Distribution } from "@fne/ui";
import { Scatter } from "@fne/ui";
import {
	bestMine,
	leadersOf,
	pairPoints,
	hasSpread,
	qualified,
	spreadOf,
	type ChartRow,
	type Direction,
	type StatPair,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

export type { ChartRow, StatPair } from "./model.ts";

type Measure = {
	// Short label for axes, full name for titles
	label: (stat: string) => string;
	name: (stat: string) => string;
	format: (stat: string, value: number) => string;
};

const CHART_HEIGHT = 220;

const Leaders = ({
	rows,
	stat,
	dir,
	m,
}: {
	rows: ChartRow[];
	stat: string;
	dir: Direction;
	m: Measure;
}) => {
	const leaders = leadersOf(rows, stat, dir);
	const top = Math.max(...leaders.map((l) => Math.abs(l.value)), 1e-9);
	return (
		<Panel span={4} title={m.name(stat)} meta={copy.statCharts.leaders}>
			<BarList
				label={fill(copy.statCharts.leadersIn, { stat: m.label(stat) })}
				rows={leaders.map(({ row, value }, i) => ({
					key: String(row.id),
					rank: i + 1,
					label: <a href={row.href}>{row.name}</a>,
					bar: (
						<Meter
							value={Math.abs(value)}
							domain={[0, top]}
							tone={row.mine ? "accent" : "grey"}
						/>
					),
					value: m.format(stat, value),
					subject: row.mine,
				}))}
			/>
		</Panel>
	);
};

const Spread = ({
	rows,
	stat,
	dir,
	m,
}: {
	rows: ChartRow[];
	stat: string;
	dir: Direction;
	m: Measure;
}) => {
	const spread = spreadOf(rows, stat);
	const mine = spread ? bestMine(spread.values, dir) : undefined;
	return (
		<Panel
			span={4}
			title={copy.statCharts.acrossLeague}
			meta={fill(copy.statCharts.qualified, {
				count: spread?.values.length ?? 0,
			})}
		>
			{spread ? (
				<Distribution
					values={spread.values.map((v) => v.value)}
					subject={mine?.value}
					subjectLabel={mine?.row.name ?? ""}
					median={spread.median}
					format={(v) => m.format(stat, v)}
					height={CHART_HEIGHT}
					label={fill(copy.statCharts.distributionOf, { stat: m.label(stat) })}
				/>
			) : (
				<EmptyState>{copy.statCharts.empty}</EmptyState>
			)}
		</Panel>
	);
};

const Relationship = ({
	rows,
	pair,
	m,
	tagMine,
}: {
	rows: ChartRow[];
	pair: StatPair;
	m: Measure;
	tagMine: boolean;
}) => {
	const points = pairPoints(rows, pair, tagMine);
	const median = (stat: string) => spreadOf(rows, stat)?.median ?? 0;
	return (
		<Panel
			span={4}
			title={m.name(pair.y)}
			meta={fill(copy.statCharts.against, { stat: m.label(pair.x) })}
		>
			{points.length > 1 ? (
				<Scatter
					points={points}
					x={{
						label: m.label(pair.x),
						format: (v) => m.format(pair.x, v),
						median: median(pair.x),
					}}
					y={{
						label: m.label(pair.y),
						format: (v) => m.format(pair.y, v),
						median: median(pair.y),
						invert: pair.invertY,
					}}
					height={CHART_HEIGHT}
					label={fill(copy.statCharts.relationship, {
						y: m.label(pair.y),
						x: m.label(pair.x),
					})}
				/>
			) : (
				<EmptyState>{copy.statCharts.empty}</EmptyState>
			)}
		</Panel>
	);
};

// Leaders, the league's spread and a volume against efficiency view of one stat family. The charts follow the table's sort, so sorting a column redraws them for that stat
export const StatCharts = ({
	rows,
	stat,
	dir,
	pair,
	measure,
	tagMine = false,
}: {
	rows: ChartRow[];
	stat: string;
	dir: Direction;
	pair: StatPair | undefined;
	measure: Measure;
	// Teams name the user's own point, players leave every point to the tooltip
	tagMine?: boolean;
}) => {
	const pool = qualified(rows, pair?.volume);
	if (!hasSpread(pool, stat)) {
		return null;
	}
	return (
		<Grid>
			<Leaders rows={pool} stat={stat} dir={dir} m={measure} />
			<Spread rows={pool} stat={stat} dir={dir} m={measure} />
			{pair ? (
				<Relationship rows={pool} pair={pair} m={measure} tagMine={tagMine} />
			) : null}
		</Grid>
	);
};
