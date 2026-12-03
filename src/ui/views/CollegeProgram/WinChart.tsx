import type { View } from "@fne/contract";
import { Panel, recordText } from "@fne/ui";
import { Lines, type LineMarker, type LineX } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Page = NonNullable<
	Extract<View<"collegeProgram">, { building: false }>["page"]
>;
type Season = Page["overview"]["history"][number];

const CHART = copy.college.program.overview.history.chart;
const HEADER = copy.college.program.header;
const CHART_HEIGHT = 240;
const MIN_SEASONS = 2;
const EVEN_SHARE = 0.5;
const TITLE_MARK = {
	national: { label: HEADER.nationalChampion, shape: "diamond" },
	conference: { label: HEADER.conferenceChampion, shape: "ring" },
} as const;

const share = (line: Season) => line.won / (line.won + line.lost);

const winPct = (value: number) =>
	value >= 1 ? "1.000" : value.toFixed(3).slice(1);

const markersOf = (seasons: Season[]): LineMarker[] =>
	seasons.flatMap((line, index) =>
		line.title ? [{ index, ...TITLE_MARK[line.title] }] : [],
	);

export const WinChart = ({
	history,
	program,
}: {
	history: Season[];
	program: string;
}) => {
	const seasons = history
		.filter((line) => line.won + line.lost > 0)
		.toReversed();
	if (seasons.length < MIN_SEASONS) {
		return null;
	}
	const x: LineX[] = seasons.map((line) => ({
		key: line.season,
		label: String(line.season),
	}));
	return (
		<Panel title={CHART.title} span={6}>
			<Lines
				x={x}
				series={[
					{
						key: "program",
						label: program,
						tone: "accent",
						values: seasons.map(share),
					},
				]}
				format={winPct}
				height={CHART_HEIGHT}
				fill
				label={fill(CHART.chartLabel, { program })}
				xTitle={CHART.xTitle}
				yTitle={CHART.yTitle}
				references={[
					{ value: EVEN_SHARE, label: CHART.reference, tone: "ink" },
				]}
				markers={markersOf(seasons)}
				tip={(i) => (
					<>
						<b>{seasons[i]!.season}</b>
						{recordText(seasons[i]!.won, seasons[i]!.lost)}{" "}
						{winPct(share(seasons[i]!))}
					</>
				)}
			/>
		</Panel>
	);
};
