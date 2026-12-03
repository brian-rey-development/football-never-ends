import {
	isInReportMemory,
	REPORTS_PER_SEASON_LIMIT,
} from "@fne/football/scouting";
import { getReportPrecision } from "../../../common/scoutingReports.ts";
import type { AiScoutingReport } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getScoutingLevel } from "./estimate/levels.ts";
import type { Spending } from "./aiSelection.ts";

// One more report from the team in the season. A team's reports on a player in a season are one entry, so what is kept for a player is a team and a season and never a week. The reports have numbers from the first, and a later one gets the next number whatever it is worth, so the numbers of two reports can't meet.
export const addReport = (
	reports: readonly AiScoutingReport[],
	season: number,
	precision: number,
): AiScoutingReport[] => {
	const found = reports.find((report) => report.season === season);
	if (found === undefined) {
		const first = season * REPORTS_PER_SEASON_LIMIT;
		return [...reports, { season, precision, count: 1, first }];
	}
	if (found.count >= REPORTS_PER_SEASON_LIMIT) {
		return [...reports];
	}
	const count = found.count + 1;
	const mean = (found.precision * found.count + precision) / count;
	return reports.map((report) =>
		report === found ? { ...found, precision: mean, count } : report,
	);
};

const dropOld = (reports: AiScoutingReport[], season: number) =>
	reports.filter((report) => isInReportMemory(report.season, season));

const getPlayerSpending = (spending: Spending[]) => {
	const byPlayer = new Map<number, { tid: number; precision: number }[]>();
	for (const { tid, pids } of spending) {
		const precision = getReportPrecision(getScoutingLevel(tid));
		for (const pid of pids) {
			const reports = byPlayer.get(pid) ?? [];
			reports.push({ tid, precision });
			byPlayer.set(pid, reports);
		}
	}
	return byPlayer;
};

const withReports = (
	p: Player,
	spent: { tid: number; precision: number }[],
) => {
	const season = g.get("season");
	const stored: Record<number, AiScoutingReport[]> = {};
	for (const [tid, reports] of Object.entries(p.aiScoutingReports ?? {})) {
		stored[Number(tid)] = dropOld(reports, season);
	}
	for (const { tid, precision } of spent) {
		stored[tid] = addReport(stored[tid] ?? [], season, precision);
	}
	return { ...p, aiScoutingReports: stored };
};

// The players with their reports added, and nothing written, so a week that can't be worked out leaves no half of it behind
export const planSpending = async (spending: Spending[]) => {
	const planned: Player[] = [];
	for (const [pid, spent] of getPlayerSpending(spending)) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			planned.push(withReports(p, spent));
		}
	}
	return planned;
};
