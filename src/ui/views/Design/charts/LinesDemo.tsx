import { Panel } from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import {
	Lines,
	type LineMarker,
	type LineReference,
	type LineSeries,
	type LineX,
} from "@fne/ui";

const T = copy.designLines;

const SEASONS = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
const ATLANTA = [0.375, 0.438, 0.5, 0.688, 0.813, 0.75, 0.563];
const DIVISION = [0.563, 0.5, 0.625, 0.5, 0.438, 0.563, 0.5];
const TITLE_SEASON = 2023;
const CHART_HEIGHT = 260;

const X: LineX[] = SEASONS.map((season) => ({
	key: season,
	label: String(season),
}));

const SERIES: LineSeries[] = [
	{ key: "atl", label: T.atlanta, tone: "accent", values: ATLANTA },
	{ key: "div", label: T.divisionAverage, tone: "muted", values: DIVISION },
];

const REFERENCES: LineReference[] = [
	{ value: 0.5, label: T.reference, tone: "ink" },
];

const MARKERS: LineMarker[] = [
	{
		index: SEASONS.indexOf(TITLE_SEASON),
		label: T.wonTitle,
		shape: "diamond",
	},
];

const winPct = (v: number) => (v >= 1 ? "1.000" : v.toFixed(3).slice(1));

export const LinesDemo = () => (
	<Panel title={T.title} meta={T.meta} span={12}>
		<Lines
			x={X}
			series={SERIES}
			format={winPct}
			height={CHART_HEIGHT}
			label={T.label}
			xTitle={copy.terms.season.label}
			yTitle={T.yTitle}
			references={REFERENCES}
			markers={MARKERS}
			tip={(i) => (
				<>
					<b>{SEASONS[i]}</b>
					{fill(T.atlantaValue, { value: winPct(ATLANTA[i]!) })}
					<br />
					{fill(T.divisionValue, { value: winPct(DIVISION[i]!) })}
				</>
			)}
		/>
	</Panel>
);
