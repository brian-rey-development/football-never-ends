import type {
	AnalyticsMetric,
	CompareTabData,
	FootballAnalytics,
} from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { detailUrl, fmt } from "./format.ts";

const THOUSANDS = 1000;
const CAP_DIGITS = 1;

export type CompareProps = { data: FootballAnalytics; tab: CompareTabData };

export const metricOf = (tab: CompareTabData, key: string): AnalyticsMetric =>
	tab.metrics.find((m) => m.key === key)!;

export const show = (m: AnalyticsMetric, v: number) => fmt(v, m.format, m.key);

export const rowOf = (tab: CompareTabData, pid: number) =>
	tab.rows.find((r) => r.pid === pid)!;

export const chosen = (tab: CompareTabData) =>
	tab.selected.map((pid) => rowOf(tab, pid));

export const cap = (amount: number | undefined) =>
	amount === undefined
		? ""
		: helpers.formatCurrency(amount / THOUSANDS, "M", CAP_DIGITS);

const compareUrl = (data: FootballAnalytics, group: string, pids: number[]) =>
	pids.length > 0
		? detailUrl("compare", data.team, data.season, group, pids.join("-"))
		: detailUrl("compare", data.team, data.season, group);

export const go = (data: FootballAnalytics, group: string, pids: number[]) =>
	void realtimeUpdate([], compareUrl(data, group, pids));
