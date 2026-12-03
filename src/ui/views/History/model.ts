import { copy } from "../../copy.ts";
import { showStatsByType } from "../../../common/awards.ts";
import { getCol } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

export type SummaryView = Exclude<
	View<"history">,
	{ invalidSeason: true; season: number }
>;
export type IndividualAward = SummaryView["awards"]["individualAwards"][number];
export type TeamAward = SummaryView["awards"]["teamAwards"][number];
export type Winner = NonNullable<IndividualAward["winner"]>;
type Selection = TeamAward["winner"][number][number];
export type Retired = SummaryView["retiredPlayers"][number];

const isWinner = (p: Selection | undefined): p is Winner =>
	p !== undefined && "pid" in p && p.pid !== undefined;

type StatSource = Pick<Winner, "stats" | "statOverrides">;

// keyStats is already a sentence, every other stat is joined with its short name
export const statsLine = (
	p: StatSource,
	showStats: IndividualAward["showStats"],
) =>
	(showStatsByType[showStats] ?? [])
		.map((stat) => {
			const value = p.statOverrides?.[stat] ?? p.stats[stat];
			const text = helpers.roundStat(value, stat);
			return stat === "keyStats"
				? text
				: `${text} ${getCol(`stat:${stat}`).title}`;
		})
		.join(", ");

export type AwardRow = {
	key: string;
	award: IndividualAward;
	playoffs: boolean;
};

export const awardRows = (view: SummaryView): AwardRow[] => [
	...view.awards.individualAwardsPlayoffs.map((award, i) => ({
		key: `p${i}`,
		award,
		playoffs: true,
	})),
	...view.awards.individualAwards.map((award, i) => ({
		key: `r${i}`,
		award,
		playoffs: false,
	})),
];

export type SlotRow = {
	key: number;
	pos: string;
	picks: (Winner | undefined)[];
};

// Every all-league team lists the same positions in the same order, so one row per slot lines the teams up side by side
export const slotRows = (award: TeamAward): SlotRow[] => {
	const size = Math.max(0, ...award.winner.map((team) => team.length));
	return Array.from({ length: size }, (_, i) => {
		const picks = award.winner.map((team) => team[i]);
		return {
			key: i,
			pos: picks.find((p) => p?.pos)?.pos ?? "",
			picks: picks.map((p) => (isWinner(p) ? p : undefined)),
		};
	});
};

const teamName = (t: { seasonAttrs: { region: string; name: string } }) =>
	`${t.seasonAttrs.region} ${t.seasonAttrs.name}`;

const championItem = (view: SummaryView): StatItem => ({
	label: copy.league.shared.champion,
	value: view.champ ? teamName(view.champ) : copy.league.shared.none,
	note: view.champ ? helpers.formatRecord(view.champ.seasonAttrs) : undefined,
});

const bestRecordItem = (view: SummaryView): StatItem | undefined => {
	const best = Array.from(view.awards.bestRecordConfs.values())
		.filter((t) => t !== undefined)
		.toSorted((a, b) => b.seasonAttrs.won - a.seasonAttrs.won)[0];
	return best
		? {
				label: copy.league.shared.bestRecord,
				value: teamName(best),
				note: helpers.formatRecord(best.seasonAttrs),
			}
		: undefined;
};

const MVP = "Most Valuable Player";

const mvpItem = (view: SummaryView): StatItem | undefined => {
	const winner = view.awards.individualAwards.find(
		(a) => a.name === MVP,
	)?.winner;
	return winner
		? {
				label: copy.history.summary.mvp,
				value: winner.name,
				note: `${winner.pos}, ${winner.stats.abbrev}`,
			}
		: undefined;
};

export const summaryItems = (view: SummaryView): StatItem[] =>
	[
		championItem(view),
		bestRecordItem(view),
		mvpItem(view),
		{ label: copy.history.summary.retired, value: view.retiredPlayers.length },
	].filter((item): item is StatItem => item !== undefined);

// Hall of famers lead, then the longest careers by the sport's value stat
export const notableFirst = (view: Pick<SummaryView, "retiredPlayers">) =>
	view.retiredPlayers.toSorted(
		(a, b) =>
			Number(!!b.hof) - Number(!!a.hof) || (b.stat ?? 0) - (a.stat ?? 0),
	);
