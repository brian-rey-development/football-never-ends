import { copy } from "../../copy.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

export type YearsView = View<"leadersYears">;
export type SeasonLeaders = YearsView["allLeaders"][number];
export type YearLeader = SeasonLeaders["leaders"][number];

// The podium is what a GM compares across eras, the rest of the top ten is noise at this width
export const PODIUM = 3;

export const leaderName = (p: Pick<YearLeader, "firstName" | "lastName">) =>
	`${p.firstName} ${p.lastName}`;

const bestSeason = (rows: SeasonLeaders[]) =>
	rows
		.filter((row) => row.leaders[0])
		.toSorted((a, b) => b.leaders[0]!.stat - a.leaders[0]!.stat)[0];

const mostTitles = (rows: SeasonLeaders[]) => {
	const counts = new Map<number, { p: YearLeader; n: number }>();
	for (const row of rows) {
		const p = row.leaders[0];
		if (p) {
			counts.set(p.pid, { p, n: (counts.get(p.pid)?.n ?? 0) + 1 });
		}
	}
	return [...counts.values()].toSorted((a, b) => b.n - a.n)[0];
};

export const summaryItems = (view: YearsView): StatItem[] => {
	const best = bestSeason(view.allLeaders);
	const most = mostTitles(view.allLeaders);
	const mine = view.allLeaders.filter((row) => row.leaders[0]?.userTeam).length;
	return [
		{
			label: copy.terms.bestSeason.label,
			value: best
				? helpers.roundStat(best.leaders[0]!.stat, view.stat, true)
				: copy.league.shared.none,
			note: best
				? `${leaderName(best.leaders[0]!)}, ${best.season}`
				: undefined,
		},
		{
			label: copy.leadersYears.summary.mostTimesFirst,
			value: most ? most.n : 0,
			note: most ? leaderName(most.p) : undefined,
		},
		{ label: copy.leadersYears.summary.yourTeamLeads, value: mine },
	];
};
