import { mean } from "@fne/kernel";
import type { Play } from "../../util/matchCenter/index.ts";
import { copy } from "../../copy.ts";

export type PeriodKey = "all" | "h1" | "h2" | "q1" | "q2" | "q3" | "q4" | "ot";
export type SituationKey = "all" | "d1" | "d2" | "d3" | "d4" | "rz";
export type Filters = { period: PeriodKey; situation: SituationKey };

export const PERIODS: [PeriodKey, string][] = [
	["all", copy.liveGame.analytics.periods.all],
	["h1", copy.liveGame.analytics.periods.h1],
	["h2", copy.liveGame.analytics.periods.h2],
	["q1", copy.liveGame.analytics.periods.q1],
	["q2", copy.liveGame.analytics.periods.q2],
	["q3", copy.liveGame.analytics.periods.q3],
	["q4", copy.liveGame.analytics.periods.q4],
	["ot", copy.liveGame.analytics.periods.ot],
];

export const SITUATIONS: [SituationKey, string][] = [
	["all", copy.liveGame.analytics.situations.all],
	["d1", copy.liveGame.analytics.situations.d1],
	["d2", copy.liveGame.analytics.situations.d2],
	["d3", copy.liveGame.analytics.situations.d3],
	["d4", copy.liveGame.analytics.situations.d4],
	["rz", copy.liveGame.analytics.situations.rz],
];

const RED_ZONE = 80;
const QUARTER_PREFIX = "q";

const inPeriod = (quarter: number, key: PeriodKey, numPeriods: number) => {
	const half = numPeriods / 2;
	switch (key) {
		case "all":
			return true;
		case "h1":
			return quarter <= half;
		case "h2":
			return quarter > half && quarter <= numPeriods;
		case "ot":
			return quarter > numPeriods;
		default:
			return quarter === Number(key.slice(QUARTER_PREFIX.length));
	}
};

const inSituation = (play: Play, key: SituationKey) => {
	if (key === "all") {
		return true;
	}
	return key === "rz"
		? play.scrimmage >= RED_ZONE
		: play.down === Number(key.slice(1));
};

export const filterPlays = (
	plays: readonly Play[],
	filters: Filters,
	numPeriods: number,
) =>
	plays.filter(
		(p) =>
			inPeriod(p.quarter, filters.period, numPeriods) &&
			inSituation(p, filters.situation),
	);

export const isSnap = (p: Play) =>
	p.kind === "pass" || p.kind === "run" || p.kind === "sack";

export const meanEpa = (plays: readonly Play[]) => {
	const values = plays.flatMap((p) => (p.epa === undefined ? [] : [p.epa]));
	return mean(values);
};

export const successShare = (plays: readonly Play[]) =>
	plays.length === 0
		? undefined
		: plays.filter((p) => (p.epa ?? 0) > 0).length / plays.length;
