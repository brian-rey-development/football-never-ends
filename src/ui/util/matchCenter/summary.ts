import { mean, sum } from "@fne/kernel";
import type { RunLane, TeamNum } from "@fne/football";
import { SCRIMMAGE_KINDS } from "./plays.ts";
import type { Drive, LaneSummary, Pair, Play, TeamSummary } from "./types.ts";

const THIRD_DOWN = 3;
const EXPLOSIVE_PASS = 20;
const EXPLOSIVE_RUN = 10;

const RUN_LANES: readonly RunLane[] = [
	"leftEnd",
	"leftTackle",
	"leftGuard",
	"middle",
	"rightGuard",
	"rightTackle",
	"rightEnd",
];

const isExplosive = (p: Play) =>
	(p.kind === "pass" && p.yards >= EXPLOSIVE_PASS) ||
	(p.kind === "run" && p.yards >= EXPLOSIVE_RUN);

const epas = (plays: readonly Play[]) =>
	plays.flatMap((p) => (p.epa === undefined ? [] : [p.epa]));

const yardsOf = (plays: readonly Play[], kinds: Play["kind"][]) =>
	sum(plays.filter((p) => kinds.includes(p.kind)).map((p) => p.yards));

const thirdDowns = (plays: readonly Play[]): Pair<number> => {
	const thirds = plays.filter((p) => p.down === THIRD_DOWN);
	return [thirds.filter((p) => p.firstDown).length, thirds.length];
};

const teamSummary = (
	all: readonly Play[],
	drives: readonly Drive[],
	t: TeamNum,
): TeamSummary => {
	const own = all.filter((p) => p.t === t);
	const snaps = own.filter(
		(p) => SCRIMMAGE_KINDS.has(p.kind) && p.kind !== "kneel",
	);
	const values = epas(snaps);
	const yards = sum(snaps.map((p) => p.yards));
	return {
		plays: snaps.length,
		yards,
		passYards: yardsOf(snaps, ["pass", "sack"]),
		rushYards: yardsOf(snaps, ["run"]),
		yardsPerPlay: snaps.length === 0 ? 0 : yards / snaps.length,
		firstDowns: own.filter((p) => p.firstDown && p.kind !== "kickoff").length,
		thirdDowns: thirdDowns(snaps),
		turnovers: own.filter((p) => p.turnover).length,
		epaPerPlay: mean(values),
		successRate: mean(values.map((v) => (v > 0 ? 1 : 0))),
		explosive: snaps.filter(isExplosive).length,
		possessionSeconds: sum(
			drives.filter((d) => d.t === t).map((d) => d.seconds),
		),
		sacks: own.filter((p) => p.kind === "sack").length,
	};
};

export const teamSummaries = (
	plays: readonly Play[],
	drives: readonly Drive[],
): Pair<TeamSummary> => [
	teamSummary(plays, drives, 0),
	teamSummary(plays, drives, 1),
];

const laneSummary = (runs: readonly Play[], lane: RunLane): LaneSummary => {
	const inLane = runs.filter((p) => p.run?.lane === lane);
	return {
		lane,
		att: inLane.length,
		yds: sum(inLane.map((p) => p.yards)),
		success: inLane.filter((p) => (p.epa ?? 0) > 0).length,
	};
};

export const laneSummaries = (plays: readonly Play[]): Pair<LaneSummary[]> =>
	([0, 1] as const).map((t) => {
		const runs = plays.filter((p) => p.t === t && p.kind === "run");
		return RUN_LANES.map((lane) => laneSummary(runs, lane));
	}) as Pair<LaneSummary[]>;

const countKeys = (keys: readonly string[]) => {
	const counts = new Map<string, number>();
	for (const key of keys) {
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return [...counts]
		.map(([key, count]) => ({ key, count }))
		.toSorted((a, b) => b.count - a.count);
};

export const personnelUsage = (plays: readonly Play[]) =>
	([0, 1] as const).map((t) =>
		countKeys(
			plays.flatMap((p) => (p.t === t && p.personnel ? [p.personnel] : [])),
		),
	) as Pair<{ key: string; count: number }[]>;
