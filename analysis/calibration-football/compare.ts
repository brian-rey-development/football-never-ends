import { classify } from "./status.ts";
import { METRICS } from "./metrics.ts";
import { PLAYER_STATS } from "./players.ts";
import { sdStandardError } from "./stats.ts";
import type {
	Dispersion,
	Measurement,
	Metric,
	Results,
	Stability,
	Status,
	Targets,
} from "./types.ts";

export type Comparison = {
	metric: Metric;
	sim: Measurement;
	nfl: Measurement;
	delta: number | null;
	status: Status | undefined;
};

export type DispersionComparison = {
	stat: (typeof PLAYER_STATS)[number];
	sim: Dispersion;
	nfl: Dispersion;
	sdStatus: Status | undefined;
};

export type StabilityComparison = {
	stat: (typeof PLAYER_STATS)[number];
	sim: Stability;
	nfl: Stability;
	delta: number | null;
	status: Status | undefined;
};

export type Comparisons = {
	scalars: Comparison[];
	dispersion: DispersionComparison[];
	stability: StabilityComparison[];
};

const NO_MEASUREMENT: Measurement = { value: null, n: 0 };
const NO_DISPERSION: Dispersion = {
	n: 0,
	mean: null,
	sd: null,
	p10: null,
	p90: null,
};
const NO_STABILITY: Stability = { r: null, n: 0 };

const delta = (sim: number | null, nfl: number | null) =>
	sim === null || nfl === null ? null : sim - nfl;

export const sdMeasurement = (d: Dispersion): Measurement => ({
	value: d.sd,
	n: d.n,
	...(d.sd === null || d.n < 2 ? {} : { se: sdStandardError(d.sd, d.n) }),
});

export const correlationMeasurement = (s: Stability): Measurement => ({
	value: s.r,
	n: s.n,
});

const compareScalars = (sim: Results, targets: Targets): Comparison[] =>
	METRICS.map((metric) => {
		const simM = sim.metrics[metric.id] ?? NO_MEASUREMENT;
		const nflM = targets.metrics[metric.id] ?? NO_MEASUREMENT;
		return {
			metric,
			sim: simM,
			nfl: nflM,
			delta: delta(simM.value, nflM.value),
			status: classify(metric.unit, simM, nflM),
		};
	});

const compareDispersion = (
	sim: Results,
	targets: Targets,
): DispersionComparison[] =>
	PLAYER_STATS.map((stat) => {
		const simD = sim.dispersion[stat.id] ?? NO_DISPERSION;
		const nflD = targets.dispersion[stat.id] ?? NO_DISPERSION;
		return {
			stat,
			sim: simD,
			nfl: nflD,
			sdStatus: classify(stat.unit, sdMeasurement(simD), sdMeasurement(nflD)),
		};
	});

const compareStability = (
	sim: Results,
	targets: Targets,
): StabilityComparison[] =>
	PLAYER_STATS.map((stat) => {
		const simS = sim.stability[stat.id] ?? NO_STABILITY;
		const nflS = targets.stability[stat.id] ?? NO_STABILITY;
		return {
			stat,
			sim: simS,
			nfl: nflS,
			delta: delta(simS.r, nflS.r),
			status: classify(
				"corr",
				correlationMeasurement(simS),
				correlationMeasurement(nflS),
			),
		};
	});

export const compare = (sim: Results, targets: Targets): Comparisons => ({
	scalars: compareScalars(sim, targets),
	dispersion: compareDispersion(sim, targets),
	stability: compareStability(sim, targets),
});
