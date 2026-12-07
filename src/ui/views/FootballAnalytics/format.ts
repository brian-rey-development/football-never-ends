import { signed } from "@fne/kernel";
import {
	type AnalyticsTab,
	type AnalyticsTeam,
	formatProfileValue,
	type ProfileValueFormat,
} from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import { copy } from "../../copy.ts";

const EPA_DIGITS = 2;
const PCT_DIGITS = 1;
const PERCENT = 100;

// EPA and CPOE are amounts above or below zero, so they always carry a sign. Rates and counts never do
const SIGNED_METRIC = /epa|cpoe/i;

export const fmt = (value: number, format: ProfileValueFormat, key = "") => {
	if (!SIGNED_METRIC.test(key)) {
		return formatProfileValue(value, format);
	}
	return format === "pct"
		? `${signed(value * PERCENT, PCT_DIGITS)}%`
		: signed(value, EPA_DIGITS);
};

const DIFF_DIGITS: Record<ProfileValueFormat, number> = {
	pct: PCT_DIGITS,
	dec1: 1,
	dec2: EPA_DIGITS,
	int: 0,
};

// A difference from the league average, always signed, in the unit of the measure
export const diffText = (diff: number, format: ProfileValueFormat) =>
	format === "pct"
		? `${signed(diff * PERCENT, PCT_DIGITS)}%`
		: signed(diff, DIFF_DIGITS[format]);

// The result under each week of a chart, in the win, loss or tie colour
export const OUTCOME_CLASS = {
	W: "ds-win",
	L: "ds-loss",
	T: "ds-label",
} as const;

export const epa = (value: number) => signed(value, EPA_DIGITS);

export const pct = (value: number) => formatProfileValue(value, "pct");

export const rankText = (rank: number) => helpers.ordinal(rank);

const TIPS = copy.footballAnalytics.tips;

// Advanced measures carry their one-line definition wherever they appear, read from the metric's key so a new EPA or success measure is covered too
const TIP_RULES: [RegExp, string][] = [
	[/success/i, TIPS.successRate],
	[/cpoe/i, TIPS.cpoe],
	[/adot/i, TIPS.adot],
	[/explosive/i, TIPS.explosive],
	[/epa/i, TIPS.epa],
];

export const metricTip = (key: string) =>
	TIP_RULES.find(([rule]) => rule.test(key))?.[1];

export const middle = (values: readonly number[]) => {
	const sorted = values.toSorted((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	if (sorted.length === 0) {
		return 0;
	}
	return sorted.length % 2 === 1
		? sorted[mid]!
		: (sorted[mid - 1]! + sorted[mid]!) / 2;
};

export const teamUrl = (
	tab: AnalyticsTab,
	team: Pick<AnalyticsTeam, "abbrev" | "tid">,
	season: number,
) =>
	helpers.leagueUrl(["analytics", tab, `${team.abbrev}_${team.tid}`, season]);

export const detailUrl = (
	tab: AnalyticsTab,
	team: Pick<AnalyticsTeam, "abbrev" | "tid">,
	season: number,
	detail: string | number,
	extra?: string,
) => {
	const key = `${team.abbrev}_${team.tid}`;
	return extra === undefined
		? helpers.leagueUrl(["analytics", tab, key, season, detail])
		: helpers.leagueUrl(["analytics", tab, key, season, detail, extra]);
};

export const shortName = (name: string) => {
	const [first, ...rest] = name.split(" ");
	return rest.length > 0 ? `${first!.charAt(0)}. ${rest.join(" ")}` : name;
};
