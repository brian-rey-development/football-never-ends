import {
	AnalyticsLayout,
	Lines,
	Panel,
	Segmented,
	Table,
	Text,
	type Column,
} from "@fne/ui";
import { useState } from "react";
import { copy, fill } from "../../../copy.ts";
import { PASSING } from "./data.ts";

const TEXT = copy.designArchetypes.analytics;
const CHART_HEIGHT = 260;

type Season = (typeof PASSING)[number];

const yards = (v: number) => v.toFixed(1);

const COLUMNS: Column<Season>[] = [
	{
		key: "season",
		label: TEXT.season,
		align: "left",
		cell: (row) => row.season,
	},
	{ key: "yds", label: TEXT.yardsPerGame, cell: (row) => yards(row.yds) },
	{
		key: "league",
		label: TEXT.leagueAverage,
		cell: (row) => yards(row.league),
	},
	{
		key: "diff",
		label: TEXT.vsAverage,
		cell: (row) => {
			const diff = row.yds - row.league;
			return (
				<Text
					tone={diff >= 0 ? "better" : "worse"}
				>{`${diff >= 0 ? "+" : ""}${yards(diff)}`}</Text>
			);
		},
	},
	{
		key: "rank",
		label: TEXT.rank,
		cell: (row) => fill(TEXT.rankOf, { rank: row.rank }),
	},
];

const MEASURES = [
	{ id: "passing", label: TEXT.measures.passing },
	{ id: "rushing", label: TEXT.measures.rushing },
	{ id: "points", label: TEXT.measures.points },
] as const;

const Chart = () => (
	<Panel title={TEXT.chartTitle} sub={TEXT.chartSub}>
		<Lines
			label={TEXT.chartTitle}
			height={CHART_HEIGHT}
			format={yards}
			includeZero={false}
			x={PASSING.map((row) => ({ key: row.season, label: String(row.season) }))}
			series={[
				{
					key: "team",
					label: TEXT.team,
					tone: "accent",
					values: PASSING.map((row) => row.yds),
				},
				{
					key: "league",
					label: TEXT.leagueAverage,
					tone: "muted",
					dashed: true,
					values: PASSING.map((row) => row.league),
				},
			]}
			tip={(i) =>
				fill(TEXT.tip, {
					season: PASSING[i]!.season,
					yds: yards(PASSING[i]!.yds),
				})
			}
		/>
	</Panel>
);

// Analytics: the measure picked at the top, its trend across the full width with the league average as the reference, then the same numbers in a table
export const AnalyticsExample = () => {
	const [measure, setMeasure] =
		useState<(typeof MEASURES)[number]["id"]>("passing");
	return (
		<AnalyticsLayout
			header={{ title: TEXT.title, context: TEXT.context }}
			controls={
				<Segmented
					label={TEXT.measure}
					items={[...MEASURES]}
					value={measure}
					onChange={setMeasure}
				/>
			}
			chart={<Chart />}
		>
			<Panel title={TEXT.tableTitle} flush>
				<Table columns={COLUMNS} rows={PASSING} rowKey={(row) => row.season} />
			</Panel>
		</AnalyticsLayout>
	);
};
