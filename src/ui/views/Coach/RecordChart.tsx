import type { View } from "@fne/contract";
import { Panel, recordText } from "@fne/ui";
import { Lines } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { seasonMarkers } from "../LeadersYears/markers.ts";
import { pctText, winPct } from "./labels.ts";

type Props = Pick<View<"coach">, "coach" | "seasons">;

const CHART = copy.coach.chart;
const CHART_HEIGHT = 240;
const MIN_SEASONS = 2;
const EVEN_SHARE = 0.5;

type Season = Props["seasons"][number];

const isTitle = (row: Season) =>
	row.numPlayoffRounds > 0 && row.playoffRoundsWon === row.numPlayoffRounds;

const madePlayoffs = (row: Season) =>
	row.playoffRoundsWon >= 0 && !isTitle(row);

// Titles as diamonds and other playoff seasons as rings, each named once in the key
const markersOf = (seasons: readonly Season[]) => [
	...seasonMarkers(seasons.map(isTitle), CHART.wonTitle, "diamond"),
	...seasonMarkers(seasons.map(madePlayoffs), CHART.playoffs, "ring"),
];

const Tip = ({ row }: { row: Season }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const team = teamInfoCache[row.tid];
	return (
		<>
			<b>{row.season}</b>
			{team ? `${team.region} ${team.name}, ` : ""}
			{recordText(row.won, row.lost, row.tied)} {pctText(winPct(row))}
		</>
	);
};

// Drawn once two seasons are complete, because one point has no trend to show
export const RecordChart = ({ coach, seasons: all }: Props) => {
	const seasons = all.filter((row) => !row.inProgress);
	if (seasons.length < MIN_SEASONS) {
		return null;
	}
	return (
		<Panel title={CHART.title} span={12}>
			<Lines
				x={seasons.map((row) => ({
					key: row.season,
					label: String(row.season),
				}))}
				series={[
					{
						key: "winPct",
						label: CHART.series,
						tone: "accent",
						values: seasons.map(winPct),
					},
				]}
				format={pctText}
				height={CHART_HEIGHT}
				label={fill(CHART.label, { name: fullName(coach) })}
				xTitle={CHART.xTitle}
				yTitle={CHART.yTitle}
				includeZero={false}
				markers={markersOf(seasons)}
				references={[
					{ value: EVEN_SHARE, label: CHART.reference, tone: "ink" },
				]}
				tip={(i) => <Tip row={seasons[i]!} />}
			/>
		</Panel>
	);
};
