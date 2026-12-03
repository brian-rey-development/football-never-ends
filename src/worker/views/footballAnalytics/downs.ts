import { medianOr } from "@fne/kernel";
import { type PairedRow, stat, type StatTotals } from "@fne/football";
import { defenseView, type TeamTotals } from "./teamMetrics.ts";

const DOWNS = [
	{ down: 1, label: "First down" },
	{ down: 2, label: "Second down" },
	{ down: 3, label: "Third down" },
	{ down: 4, label: "Fourth down" },
] as const;

const rateOn = (t: StatTotals, down: number) => {
	const plays = stat(t, `dn${down}Ply`);
	return plays > 0 ? stat(t, `dn${down}Succ`) / plays : 0;
};

export const successByDownRows = (
	tid: number,
	teams: TeamTotals[],
): PairedRow[] => {
	const own = teams.find((team) => team.tid === tid)?.totals ?? {};
	return DOWNS.map(({ down, label }) => ({
		key: `down${down}`,
		label,
		offense: rateOn(own, down),
		defense: rateOn(defenseView(own), down),
		offenseMedian: medianOr(
			teams.map((team) => rateOn(team.totals, down)),
			0,
		),
		defenseMedian: medianOr(
			teams.map((team) => rateOn(defenseView(team.totals), down)),
			0,
		),
	}));
};
