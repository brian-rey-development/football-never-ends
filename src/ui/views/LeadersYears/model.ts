import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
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

export const summaryFacts = (view: YearsView): DetailPair[] => {
	const best = bestSeason(view.allLeaders);
	const most = mostTitles(view.allLeaders);
	const mine = view.allLeaders.filter((row) => row.leaders[0]?.userTeam).length;
	return [
		{
			label: copy.terms.bestSeason.label,
			value: best
				? `${helpers.roundStat(best.leaders[0]!.stat, view.stat, true)}, ${leaderName(best.leaders[0]!)}, ${best.season}`
				: copy.league.shared.none,
		},
		{
			label: copy.leadersYears.summary.mostTimesFirst,
			value: most
				? fill(copy.leadersYears.summary.timesFirst, {
						name: leaderName(most.p),
						count: most.n,
					})
				: copy.league.shared.none,
		},
		{ label: copy.leadersYears.summary.yourTeamLeads, value: mine },
	];
};

// The user's highest place among the season's leaders, with the player who earned it
export const bestFinish = (row: SeasonLeaders) => {
	const index = row.leaders.findIndex((p) => p.userTeam);
	return index < 0
		? undefined
		: { place: index + 1, leader: row.leaders[index]! };
};
