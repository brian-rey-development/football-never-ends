import { signed } from "@fne/kernel";
import {
	type AnalyticsTab,
	type AnalyticsTeam,
	formatProfileValue,
	type ProfileValueFormat,
} from "@fne/football";
import { helpers } from "../../util/helpers.ts";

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

export const epa = (value: number) => signed(value, EPA_DIGITS);

export const pct = (value: number) => formatProfileValue(value, "pct");

export const rankText = (rank: number) => helpers.ordinal(rank);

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
