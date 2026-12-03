import { PERCENT, Z95, fisherStandardError, fisherZ } from "./stats.ts";
import type { Measurement, MetricUnit, Status } from "./types.ts";

export const OK_RELATIVE = 0.1;
export const OFF_RELATIVE = 0.25;
export const OK_CORRELATION_GAP = 0.1;
export const OFF_CORRELATION_GAP = 0.25;
export const OK_PERCENT_POINTS = 2;
export const OFF_PERCENT_POINTS = 5;
export const MIN_SAMPLE_FOR_STATUS = 30;

const shrink = (gap: number, noise: number) => Math.max(0, gap - noise);

const rateGap = (sim: Measurement, nfl: Measurement): number => {
	const gap = Math.abs(sim.value! - nfl.value!);
	if (sim.se === undefined || nfl.se === undefined) {
		return gap;
	}
	return shrink(gap, Z95 * Math.hypot(sim.se, nfl.se));
};

// The gap between two correlations that stays after removing the Fisher z sampling error of their difference
const correlationGap = (sim: Measurement, nfl: Measurement): number => {
	const dz = fisherZ(sim.value!) - fisherZ(nfl.value!);
	const noise =
		Z95 * Math.hypot(fisherStandardError(sim.n), fisherStandardError(nfl.n));
	const remaining = shrink(Math.abs(dz), noise);
	return Math.abs(
		Math.tanh(fisherZ(nfl.value!) + Math.sign(dz) * remaining) - nfl.value!,
	);
};

const isUsable = (sim: Measurement, nfl: Measurement) =>
	sim.value !== null &&
	nfl.value !== null &&
	sim.n >= MIN_SAMPLE_FOR_STATUS &&
	nfl.n >= MIN_SAMPLE_FOR_STATUS;

const classifyCorrelation = (gap: number): Status => {
	if (gap <= OK_CORRELATION_GAP) {
		return "ok";
	}
	return gap > OFF_CORRELATION_GAP ? "off" : "warn";
};

const bandsFor = (unit: MetricUnit, nflValue: number) => {
	const scale = Math.abs(nflValue);
	const ok = OK_RELATIVE * scale;
	const off = OFF_RELATIVE * scale;
	return unit === "pct"
		? {
				ok: Math.min(ok, OK_PERCENT_POINTS),
				off: Math.min(off, OFF_PERCENT_POINTS),
			}
		: { ok, off };
};

const classifyRelative = (
	gap: number,
	unit: MetricUnit,
	nflValue: number,
): Status => {
	const bands = bandsFor(unit, nflValue);
	if (gap <= bands.ok) {
		return "ok";
	}
	return gap > bands.off ? "off" : "warn";
};

export const classify = (
	unit: MetricUnit,
	sim: Measurement,
	nfl: Measurement,
): Status | undefined => {
	if (!isUsable(sim, nfl)) {
		return undefined;
	}
	if (unit !== "corr") {
		return classifyRelative(rateGap(sim, nfl), unit, nfl.value!);
	}
	return classifyCorrelation(correlationGap(sim, nfl));
};

export const describeThresholds = () =>
	`The status looks at the gap between simulation and NFL after removing the 95% sampling error of the difference. OK when the remaining gap is within ${OK_RELATIVE * PERCENT}% of the NFL value (for percentages also within ${OK_PERCENT_POINTS} points), Off when it is beyond ${OFF_RELATIVE * PERCENT}% (for percentages also beyond ${OFF_PERCENT_POINTS} points), Warn in between. Correlations use absolute gaps of ${OK_CORRELATION_GAP} (OK) and ${OFF_CORRELATION_GAP} (Off) after the Fisher z error of the difference. No status when either side has fewer than ${MIN_SAMPLE_FOR_STATUS} observations.`;
