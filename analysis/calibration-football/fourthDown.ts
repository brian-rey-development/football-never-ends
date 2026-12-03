import { percent } from "./stats.ts";
import type { FourthDown, FourthDownChoice, Metric } from "./types.ts";

type Cell = { id: string; label: string; test: (d: FourthDown) => boolean };

const MIDFIELD_YARDS_TO_GOAL = 50;
const OPP_40_YARDS_TO_GOAL = 40;
const OPP_30_YARDS_TO_GOAL = 30;
const SHORT_TO_GO = 1;
const MEDIUM_TO_GO = 3;
const LONG_TO_GO = 6;

export const DISTANCES: Cell[] = [
	{ id: "all", label: "Any distance", test: () => true },
	{ id: "1", label: "4th and 1", test: (d) => d.toGo === SHORT_TO_GO },
	{
		id: "2_3",
		label: "4th and 2-3",
		test: (d) => d.toGo > SHORT_TO_GO && d.toGo <= MEDIUM_TO_GO,
	},
	{
		id: "4_6",
		label: "4th and 4-6",
		test: (d) => d.toGo > MEDIUM_TO_GO && d.toGo <= LONG_TO_GO,
	},
	{ id: "7p", label: "4th and 7+", test: (d) => d.toGo > LONG_TO_GO },
];

export const ZONES: Cell[] = [
	{ id: "all", label: "Anywhere", test: () => true },
	{
		id: "own",
		label: "Own half",
		test: (d) => d.yardsToGoal > MIDFIELD_YARDS_TO_GOAL,
	},
	{
		id: "mid",
		label: "Opp 50 to 41",
		test: (d) =>
			d.yardsToGoal <= MIDFIELD_YARDS_TO_GOAL &&
			d.yardsToGoal > OPP_40_YARDS_TO_GOAL,
	},
	{
		id: "opp40",
		label: "Opp 40 to 30",
		test: (d) =>
			d.yardsToGoal <= OPP_40_YARDS_TO_GOAL &&
			d.yardsToGoal >= OPP_30_YARDS_TO_GOAL,
	},
	{
		id: "in30",
		label: "Inside opp 30",
		test: (d) => d.yardsToGoal < OPP_30_YARDS_TO_GOAL,
	},
];

export type FourthDownMeasure = {
	id: string;
	label: string;
	choice: FourthDownChoice;
};

export const MEASURES: FourthDownMeasure[] = [
	{ id: "go", label: "Go for it share", choice: "go" },
	{ id: "fg", label: "Field goal attempt share", choice: "fieldGoal" },
	{ id: "punt", label: "Punt share", choice: "punt" },
];

export const CONVERSION_ID = "conv";
export const CONVERSION_LABEL = "Go for it conversion rate";
export const FOURTH_DOWN_GROUP = "Fourth down";

export const fourthDownMetricId = (
	measureId: string,
	distance: Cell,
	zone: Cell,
) => `fourth_${measureId}_${distance.id}_${zone.id}`;

const makeMetric = (
	measureId: string,
	measureLabel: string,
	distance: Cell,
	zone: Cell,
	compute: (cell: readonly FourthDown[]) => { value: number | null; n: number },
): Metric => ({
	id: fourthDownMetricId(measureId, distance, zone),
	label: `${measureLabel}, ${distance.label}, ${zone.label}`,
	unit: "pct",
	group: FOURTH_DOWN_GROUP,
	compute: ({ fourthDowns }) =>
		compute(fourthDowns.filter((d) => distance.test(d) && zone.test(d))),
});

const choiceMetric = (
	m: FourthDownMeasure,
	distance: Cell,
	zone: Cell,
): Metric =>
	makeMetric(m.id, m.label, distance, zone, (cell) =>
		percent(cell.filter((d) => d.choice === m.choice).length, cell.length),
	);

const conversionMetric = (distance: Cell, zone: Cell): Metric =>
	makeMetric(CONVERSION_ID, CONVERSION_LABEL, distance, zone, (cell) => {
		const attempts = cell.filter((d) => d.choice === "go");
		return percent(attempts.filter((d) => d.converted).length, attempts.length);
	});

export const FOURTH_DOWN_METRICS: Metric[] = DISTANCES.flatMap((distance) =>
	ZONES.flatMap((zone) => [
		...MEASURES.map((m) => choiceMetric(m, distance, zone)),
		conversionMetric(distance, zone),
	]),
);
