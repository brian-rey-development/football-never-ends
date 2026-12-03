import { mean, sampleSd } from "@fne/kernel";
import { pearson, percent, percentile, ratio } from "./stats.ts";
import type {
	Dispersion,
	MetricUnit,
	Play,
	PlayerSeason,
	PlayerStatId,
	Stability,
} from "./types.ts";

export const QB_MIN_ATTEMPTS = 200;
export const RB_MIN_CARRIES = 100;
export const RECEIVER_MIN_TARGETS = 50;
export const NON_RUNNER_MIN_ATTEMPTS = 20;

const P10 = 0.1;
const P90 = 0.9;

type Tally = {
	playerId: string;
	period: number;
	count: number;
	complete: number;
	scrambles: number;
	yds: number;
};

type PlayerStatSpec = {
	id: PlayerStatId;
	label: string;
	unit: MetricUnit;
	volumeLabel: string;
};

export const PLAYER_STATS: PlayerStatSpec[] = [
	{
		id: "qb_comp_pct",
		label: "QB completion %",
		unit: "pct",
		volumeLabel: `QBs with ${QB_MIN_ATTEMPTS}+ attempts`,
	},
	{
		id: "qb_ypa",
		label: "QB yards per attempt",
		unit: "yds",
		volumeLabel: `QBs with ${QB_MIN_ATTEMPTS}+ attempts`,
	},
	{
		id: "rb_ypc",
		label: "RB yards per carry",
		unit: "yds",
		volumeLabel: `Non-QBs with ${RB_MIN_CARRIES}+ designed carries`,
	},
	{
		id: "qb_scramble_rate",
		label: "QB scrambles per attempt or scramble",
		unit: "pct",
		volumeLabel: `QBs with ${QB_MIN_ATTEMPTS}+ attempts`,
	},
	{
		id: "rec_catch_rate",
		label: "Receiver catch rate",
		unit: "pct",
		volumeLabel: `Receivers with ${RECEIVER_MIN_TARGETS}+ targets`,
	},
];

const keyOf = (period: number, playerId: string) => `${period}|${playerId}`;

const tally = (
	plays: readonly Play[],
	select: (p: Play) => string | undefined,
): Map<string, Tally> => {
	const tallies = new Map<string, Tally>();
	for (const play of plays) {
		const playerId = select(play);
		if (playerId === undefined) {
			continue;
		}
		const key = keyOf(play.period, playerId);
		const row = tallies.get(key) ?? {
			playerId,
			period: play.period,
			count: 0,
			complete: 0,
			scrambles: 0,
			yds: 0,
		};
		row.count += 1;
		row.scrambles += play.kind === "scramble" ? 1 : 0;
		row.complete += play.complete ? 1 : 0;
		row.yds += play.yds;
		tallies.set(key, row);
	}
	return tallies;
};

const toSeasons = (
	tallies: Map<string, Tally>,
	minCount: number,
	value: (t: Tally) => number,
	exclude: (t: Tally) => boolean = () => false,
	volume: (t: Tally) => number = (t) => t.count,
): PlayerSeason[] =>
	[...tallies.values()]
		.filter((t) => volume(t) >= minCount && !exclude(t))
		.map((t) => ({ playerId: t.playerId, period: t.period, value: value(t) }));

const rate = (t: Tally) => percent(t.complete, t.count).value ?? 0;
const scrambleRate = (t: Tally) => percent(t.scrambles, t.count).value ?? 0;
const attempts = (t: Tally) => t.count - t.scrambles;
const perPlay = (t: Tally) => ratio(t.yds, t.count).value ?? 0;

export const playerSeasons = (
	plays: readonly Play[],
): Record<PlayerStatId, PlayerSeason[]> => {
	const passes = plays.filter((p) => p.kind === "pass");
	const carries = plays.filter((p) => p.kind === "run");
	const throwsAndScrambles = plays.filter(
		(p) => p.kind === "pass" || p.kind === "scramble",
	);
	const passers = tally(passes, (p) => p.passerId);
	const isPasser = (t: Tally) =>
		(passers.get(keyOf(t.period, t.playerId))?.count ?? 0) >=
		NON_RUNNER_MIN_ATTEMPTS;
	return {
		qb_comp_pct: toSeasons(passers, QB_MIN_ATTEMPTS, rate),
		qb_ypa: toSeasons(passers, QB_MIN_ATTEMPTS, perPlay),
		rb_ypc: toSeasons(
			tally(carries, (p) => p.rusherId),
			RB_MIN_CARRIES,
			perPlay,
			isPasser,
		),
		qb_scramble_rate: toSeasons(
			tally(throwsAndScrambles, (p) => p.passerId),
			QB_MIN_ATTEMPTS,
			scrambleRate,
			() => false,
			attempts,
		),
		rec_catch_rate: toSeasons(
			tally(passes, (p) => p.targetId),
			RECEIVER_MIN_TARGETS,
			rate,
		),
	};
};

export const dispersion = (seasons: readonly PlayerSeason[]): Dispersion => {
	const values = seasons.map((s) => s.value);
	return {
		n: values.length,
		mean: mean(values) ?? null,
		sd: sampleSd(values) ?? null,
		p10: percentile(values, P10),
		p90: percentile(values, P90),
	};
};

export const consecutivePairs = (seasons: readonly PlayerSeason[]) => {
	const byKey = new Map(seasons.map((s) => [keyOf(s.period, s.playerId), s]));
	return seasons.flatMap((s) => {
		const next = byKey.get(keyOf(s.period + 1, s.playerId));
		return next ? [{ first: s, second: next }] : [];
	});
};

export const stability = (seasons: readonly PlayerSeason[]): Stability => {
	const pairs = consecutivePairs(seasons);
	return {
		r: pearson(
			pairs.map((p) => p.first.value),
			pairs.map((p) => p.second.value),
		),
		n: new Set(pairs.map((pair) => pair.first.playerId)).size,
	};
};

export const computePlayerResults = (plays: readonly Play[]) => {
	const seasons = playerSeasons(plays);
	return {
		dispersion: Object.fromEntries(
			PLAYER_STATS.map((s) => [s.id, dispersion(seasons[s.id])]),
		),
		stability: Object.fromEntries(
			PLAYER_STATS.map((s) => [s.id, stability(seasons[s.id])]),
		),
	};
};
