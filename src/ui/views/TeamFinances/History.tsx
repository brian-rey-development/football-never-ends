import type { View } from "@fne/contract";
import {
	Grid,
	GridColumn,
	Panel,
	Segmented,
	StatGrid,
	type StatItem,
	Text,
} from "@fne/ui";
import { Lines, type LineSeries } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	MIN_TREND_SEASONS,
	expensesOf,
	playedSeasons,
	revenueOf,
	type SeasonRow,
} from "./seasons.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import {
	money,
	moneyMillions,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";

type Props = Pick<View<"teamFinances">, "barData" | "show"> & {
	onShow: (show: string) => void;
};

const HEIGHT = 200;
const MANY_SEASONS = 10;

const moneyItems = (row: SeasonRow): StatItem[] => {
	const revenue = revenueOf(row);
	const expenses = expensesOf(row);
	return [
		{ label: copy.terms.revenue.label, value: money(revenue) },
		{ label: copy.teamFinances.history.expenses, value: money(expenses) },
		{
			label: copy.teamFinances.history.profit,
			value: (
				<span className={revenue < expenses ? "ds-worse" : undefined}>
					{money(revenue - expenses)}
				</span>
			),
		},
		{ label: copy.teamFinances.history.cash, value: moneyMillions(row.cash) },
	];
};

const seasonItems = (row: SeasonRow, budget: boolean): StatItem[] => [
	...(budget ? moneyItems(row) : []),
	{
		...copy.teamFinances.history.attendance,
		value: helpers.numberWithCommas(Math.round(row.att || 0)),
	},
	{
		...copy.teamFinances.history.hype,
		value: row.hype.toFixed(2),
	},
	{
		label: copy.teamFinances.history.population,
		value: `${row.pop.toFixed(1)}M`,
	},
];

type Trend = {
	id: string;
	title: string;
	yTitle: string;
	format: (v: number) => string;
	series: (rows: SeasonRow[]) => LineSeries[];
};

const one =
	(key: string, label: string, value: (row: SeasonRow) => number) =>
	(rows: SeasonRow[]): LineSeries[] => [
		{ key, label, tone: "accent", values: rows.map(value) },
	];

const TRENDS: Trend[] = [
	{
		id: "revenue",
		title: copy.teamFinances.history.trends.revenueExpenses,
		yTitle: copy.teamFinances.history.axis.revenueExpenses,
		format: (v) => money(v),
		series: (rows) => [
			{
				key: "rev",
				label: copy.terms.revenue.label,
				tone: "accent",
				values: rows.map(revenueOf),
			},
			{
				key: "exp",
				label: copy.teamFinances.history.expenses,
				tone: "ink",
				values: rows.map(expensesOf),
			},
		],
	},
	{
		id: "cash",
		title: copy.teamFinances.history.cash,
		yTitle: copy.teamFinances.history.axis.cash,
		format: (v) => money(v),
		series: one(
			"cash",
			copy.teamFinances.history.cash,
			(row) => row.cash * THOUSANDS_PER_MILLION,
		),
	},
	{
		id: "attendance",
		title: copy.teamFinances.history.attendance.label,
		yTitle: copy.teamFinances.history.axis.attendance,
		format: (v) => helpers.numberWithCommas(Math.round(v)),
		series: one(
			"att",
			copy.teamFinances.history.trends.perGame,
			(row) => row.att || 0,
		),
	},
	{
		id: "hype",
		title: copy.teamFinances.history.hype.label,
		yTitle: copy.teamFinances.history.axis.hype,
		format: (v) => v.toFixed(2),
		series: one(
			"hype",
			copy.teamFinances.history.hype.label,
			(row) => row.hype,
		),
	},
];

const BUDGET_TRENDS = new Set(["revenue", "cash"]);

type TrendProps = { trend: Trend; rows: SeasonRow[] };

const TrendTip = ({ trend, rows, index }: TrendProps & { index: number }) => (
	<>
		<b>{rows[index]!.season}</b>
		{trend.series(rows).map((s) => (
			<div key={s.key}>
				{s.label} {trend.format(s.values[index] ?? 0)}
			</div>
		))}
	</>
);

const xAxisOf = (rows: SeasonRow[]) =>
	rows.map((row) => ({
		key: row.season,
		label: String(row.season),
		sub: row.champ ? copy.teamFinances.history.champion : undefined,
	}));

const TrendPanel = ({ trend, rows }: TrendProps) => (
	<Panel title={trend.title}>
		<Lines
			height={HEIGHT}
			label={fill(copy.teamFinances.history.byTitle, { title: trend.title })}
			format={trend.format}
			x={xAxisOf(rows)}
			xTitle={copy.teamFinances.history.axis.season}
			yTitle={trend.yTitle}
			series={trend.series(rows)}
			tip={(index) => <TrendTip trend={trend} rows={rows} index={index} />}
		/>
	</Panel>
);

const SHOW_ITEMS = [
	{ id: "10", label: copy.teamFinances.history.show.last10 },
	{ id: "all", label: copy.teamFinances.history.show.all },
];

const SeasonSwitch = ({ props, rows }: { props: Props; rows: SeasonRow[] }) =>
	rows.length >= MANY_SEASONS || props.show === "all" ? (
		<Segmented
			label={copy.terms.seasons.label}
			items={SHOW_ITEMS}
			value={props.show}
			onChange={props.onShow}
		/>
	) : undefined;

const SeasonPanel = ({ props, rows }: { props: Props; rows: SeasonRow[] }) => {
	const { budget } = useLocal(["budget"]);
	const current = rows.at(-1);
	return (
		<Panel
			title={
				current
					? fill(copy.teamFinances.history.seasonTitle, {
							season: current.season,
						})
					: copy.teamFinances.history.thisSeason
			}
			actions={<SeasonSwitch props={props} rows={rows} />}
		>
			{current ? (
				<StatGrid size="sm" items={seasonItems(current, budget)} />
			) : (
				<Text tone="muted" as="p">
					{EMPTY.gamesYet}
				</Text>
			)}
		</Panel>
	);
};

const TrendGrid = ({ rows }: { rows: SeasonRow[] }) => {
	const { budget } = useLocal(["budget"]);
	const trends = TRENDS.filter((t) => budget || !BUDGET_TRENDS.has(t.id));
	return (
		<Grid>
			{trends.map((trend) => (
				<GridColumn key={trend.id} span={6}>
					<TrendPanel trend={trend} rows={rows} />
				</GridColumn>
			))}
		</Grid>
	);
};

// This season's books, and how money, crowds and hype have moved once there is more than one season to compare
export const History = (props: Props) => {
	const rows = playedSeasons(props.barData);
	return (
		<>
			<SeasonPanel props={props} rows={rows} />
			{rows.length >= MIN_TREND_SEASONS ? <TrendGrid rows={rows} /> : null}
		</>
	);
};
