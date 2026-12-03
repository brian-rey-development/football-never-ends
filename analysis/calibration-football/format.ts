import { PERCENT, Z95, fisherInterval } from "./stats.ts";
import type { Measurement, MetricUnit } from "./types.ts";

const DECIMALS = 1;
const DECIMALS_PRECISE = 2;
const MISSING = "n/a";

const UNIT_SUFFIX: Record<MetricUnit, string> = {
	count: "",
	pct: "%",
	yds: "",
	pts: "",
	corr: "",
};

const decimalsFor = (unit: MetricUnit) =>
	unit === "pct" || unit === "pts" ? DECIMALS : DECIMALS_PRECISE;

export const formatNumber = (unit: MetricUnit, value: number | null) =>
	value === null ? MISSING : value.toFixed(decimalsFor(unit));

export const formatValue = (unit: MetricUnit, value: number | null): string =>
	value === null ? MISSING : `${formatNumber(unit, value)}${UNIT_SUFFIX[unit]}`;

const halfWidth = (unit: MetricUnit, m: Measurement): number | undefined => {
	if (m.value === null) {
		return undefined;
	}
	if (unit === "corr") {
		const interval = fisherInterval(m.value, m.n);
		return interval && (interval[1] - interval[0]) / 2;
	}
	return m.se === undefined ? undefined : Z95 * m.se;
};

export const formatInterval = (unit: MetricUnit, m: Measurement): string => {
	const base = formatValue(unit, m.value);
	const half = halfWidth(unit, m);
	return half === undefined ? base : `${base} +-${formatNumber(unit, half)}`;
};

export const formatDelta = (
	unit: MetricUnit,
	deltaValue: number | null,
	nfl: number | null,
): string => {
	if (deltaValue === null || nfl === null) {
		return MISSING;
	}
	const sign = deltaValue >= 0 ? "+" : "";
	if (unit === "pct") {
		return `${sign}${deltaValue.toFixed(DECIMALS)} pp`;
	}
	const absolute = `${sign}${deltaValue.toFixed(DECIMALS_PRECISE)}`;
	if (nfl === 0) {
		return absolute;
	}
	const relative = (PERCENT * deltaValue) / nfl;
	return `${absolute} (${sign}${relative.toFixed(DECIMALS)}%)`;
};
