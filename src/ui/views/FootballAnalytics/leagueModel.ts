import { signed } from "@fne/kernel";
import type { AnalyticsMetric, LeagueRow, LeagueTabData } from "@fne/football";
import { epa } from "./format.ts";
import { copy } from "../../copy.ts";

export type Side = "offense" | "defense";

// One axis of a team chart: a metric read from the offense or from what the defense allowed. A style, such as how often a team passes, is neutral and has no better end
export type AxisSpec = {
	label: string;
	key: string;
	side: Side;
	invert?: boolean;
	neutral?: boolean;
};

export type ScatterSpec = {
	id: string;
	title: string;
	tip: string;
	x: AxisSpec;
	y: AxisSpec;
	// The offense against the defense chart also places the team on the net figure
	net?: boolean;
};

export type Mode = {
	scatters: ScatterSpec[];
	columns: [Side, string][];
	netKey: string;
	net: { label: string; tip: string };
	netFormat: (v: number) => string;
};

const TEXT = copy.footballAnalytics.league;

export const metricOf = (league: LeagueTabData, key: string): AnalyticsMetric =>
	league.metrics.find((m) => m.key === key)!;

export const readAxis =
	(spec: Pick<AxisSpec, "side" | "key">) => (row: LeagueRow) =>
		row[spec.side][spec.key]!;

export const netOf = (key: string) => (row: LeagueRow) =>
	row.offense[key]! - row.defense[key]!;

// Whether a larger figure is better, so a defense that allows less ranks first
export const higherIsBetter = (
	metric: AnalyticsMetric,
	axis: Pick<AxisSpec, "side" | "neutral">,
) =>
	axis.neutral ? undefined : (axis.side === "offense") !== metric.lowerIsBetter;

const sideBySide = (
	id: string,
	key: string,
	text: { title: string; tip: string; x: string; y: string },
): ScatterSpec => ({
	id,
	title: text.title,
	tip: text.tip,
	x: { label: text.x, key, side: "offense" },
	y: { label: text.y, key, side: "defense", invert: true },
});

const S = TEXT.scatters;

const TRACKED_SCATTERS: ScatterSpec[] = [
	{ ...sideBySide("offenseDefense", "epaPlay", S.offenseDefense), net: true },
	{
		id: "offensePlayTypes",
		title: S.offensePlayTypes.title,
		tip: S.offensePlayTypes.tip,
		x: { label: S.offensePlayTypes.x, key: "epaDropback", side: "offense" },
		y: { label: S.offensePlayTypes.y, key: "epaRun", side: "offense" },
	},
	{
		id: "defensePlayTypes",
		title: S.defensePlayTypes.title,
		tip: S.defensePlayTypes.tip,
		x: {
			label: S.defensePlayTypes.x,
			key: "epaDropback",
			side: "defense",
			invert: true,
		},
		y: {
			label: S.defensePlayTypes.y,
			key: "epaRun",
			side: "defense",
			invert: true,
		},
	},
	{
		id: "playCalling",
		title: S.playCalling.title,
		tip: S.playCalling.tip,
		x: {
			label: S.playCalling.x,
			key: "dropbackRate",
			side: "offense",
			neutral: true,
		},
		y: {
			label: S.playCalling.y,
			key: "goRate",
			side: "offense",
			neutral: true,
		},
	},
];

const B = TEXT.boxScatters;

// Box score seasons compare teams on yardage and scoring, each offense against what its defense allowed
const BOX_SCATTERS: ScatterSpec[] = [
	{
		...sideBySide("offenseDefense", "ydsPerPlay", B.offenseDefense),
		net: true,
	},
	sideBySide("passing", "netYdsPerPass", B.passing),
	sideBySide("rushing", "ydsPerRush", B.rushing),
	sideBySide("scoring", "pointsPerDrive", B.scoring),
];

const paired = (keys: string[]): [Side, string][] =>
	keys.flatMap((key): [Side, string][] => [
		["offense", key],
		["defense", key],
	]);

export const MODES: Record<"tracked" | "box", Mode> = {
	tracked: {
		scatters: TRACKED_SCATTERS,
		columns: [
			...paired(["epaPlay", "success", "explosive", "pointsPerDrive"]),
			["offense", "dropbackRate"],
			["offense", "goRate"],
		],
		netKey: "epaPlay",
		net: copy.terms.netEpa,
		netFormat: epa,
	},
	box: {
		scatters: BOX_SCATTERS,
		columns: [
			...paired([
				"ydsPerPlay",
				"netYdsPerPass",
				"ydsPerRush",
				"pointsPerDrive",
			]),
			["offense", "classicSackRate"],
			["offense", "turnoversPerDrive"],
		],
		netKey: "ydsPerPlay",
		net: TEXT.netYards,
		netFormat: (v) => signed(v, 1),
	},
};
