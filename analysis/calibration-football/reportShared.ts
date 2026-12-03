import type { Comparisons } from "./compare.ts";
import { SUMMARY_METRICS } from "./metrics.ts";
import type { Status } from "./types.ts";

export const STATUS_LABEL: Record<Status, string> = {
	ok: "OK",
	warn: "Warn",
	off: "Off",
};

export const NA = "n/a";
export const SUMMARY_IDS = new Set(SUMMARY_METRICS.map((m) => m.id));

export const findScalar = (comparisons: Comparisons, id: string) =>
	comparisons.scalars.find((c) => c.metric.id === id);

export const statusText = (status: Status | undefined) =>
	status === undefined ? NA : STATUS_LABEL[status];
