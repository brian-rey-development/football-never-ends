import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";

export type HofView = View<"hallOfFame">;
export type Inductee = HofView["players"][number];

const numberStat = (row: object, stat: string) => {
	const value: unknown = (row as Record<string, unknown>)[stat];
	return typeof value === "number" ? value : undefined;
};

const textStat = (row: object, stat: string) =>
	String((row as Record<string, unknown>)[stat] ?? "");

export const careerAv = (p: Inductee) => numberStat(p.careerStats, "av");
export const bestAv = (p: Inductee) => numberStat(p.bestStats, "av");
export const careerLine = (p: Inductee) => textStat(p.careerStats, "keyStats");
export const bestLine = (p: Inductee) => textStat(p.bestStats, "keyStats");

export const draftText = (p: Inductee) =>
	p.draft.round > 0
		? fill(copy.hallOfFame.drafted, {
				year: p.draft.year,
				round: p.draft.round,
				pick: p.draft.pick,
			})
		: copy.league.shared.undrafted;

// A Hall of Famer belongs to the user's franchise when he played most of his career there, otherwise he only passed through
export const tieTo = (p: Inductee, userTid: number) => {
	if (p.legacyTid === userTid) {
		return copy.hallOfFame.ties.franchise;
	}
	if (p.statsTids.at(-1) === userTid) {
		return copy.hallOfFame.ties.retiredWithYou;
	}
	return p.statsTids.includes(userTid)
		? copy.hallOfFame.playedForYou
		: undefined;
};

export const summaryItems = (
	players: Inductee[],
	userTid: number,
): StatItem[] => {
	const ours = players.filter((p) => p.statsTids.includes(userTid));
	const mvps = players.toSorted((a, b) => b.countMvp - a.countMvp)[0];
	return [
		{ label: copy.hallOfFame.inductees, value: players.length },
		{
			label: copy.hallOfFame.playedForYou,
			value: ours.length,
			note: fill(copy.hallOfFame.summary.mostlyWithYou, {
				count: players.filter((p) => p.legacyTid === userTid).length,
			}),
		},
		{
			label: copy.hallOfFame.summary.mostMvps,
			value:
				mvps && mvps.countMvp > 0
					? `${mvps.firstName} ${mvps.lastName}`
					: copy.league.shared.none,
			note:
				mvps && mvps.countMvp > 0
					? fill(copy.hallOfFame.summary.mvpAwards, { count: mvps.countMvp })
					: undefined,
		},
	];
};
