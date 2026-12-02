import type { ProfileAxis } from "./types.ts";
import type { MetricDef } from "./metrics.ts";

export const toAxis = (def: MetricDef): ProfileAxis => ({
	key: def.key,
	label: def.label,
	short: def.short,
	format: def.format,
	lowerIsBetter: def.lowerIsBetter === true,
});

// Nearest rank on a list the caller already sorted, which is not the interpolated quantile of the kernel
export const nearestRank = (sorted: number[], q: number) =>
	sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
