import { signed } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import { type StatItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

export type H2HView = View<"headToHead">;
export type Matchup = H2HView["teams"][number];
type Totals = H2HView["totals"];

// A single game says little about a matchup, so best and worst need a few meetings
const MIN_MEETINGS = 2;

export const gamesOf = (t: Pick<Totals, "won" | "lost" | "tied" | "otl">) =>
	t.won + t.lost + t.tied + t.otl;

export const marginOf = (
	t: Pick<Totals, "won" | "lost" | "tied" | "otl" | "pts" | "oppPts">,
) => {
	const gp = gamesOf(t);
	return gp === 0 ? 0 : (t.pts - t.oppPts) / gp;
};

export const teamName = (t: Matchup) =>
	`${t.seasonAttrs.region} ${t.seasonAttrs.name}`;

const extreme = (teams: Matchup[], best: boolean) =>
	teams
		.filter((t) => gamesOf(t) >= MIN_MEETINGS)
		.toSorted(
			(a, b) =>
				(best ? 1 : -1) * (b.winp - a.winp || marginOf(b) - marginOf(a)),
		)[0];

const matchupItem = (label: string, t: Matchup | undefined): StatItem =>
	t
		? {
				label,
				value: t.seasonAttrs.abbrev,
				note: fill(copy.headToHead.summary.matchupNote, {
					record: helpers.formatRecord(t),
					margin: signed(marginOf(t), 1),
				}),
			}
		: {
				label,
				value: copy.league.shared.noneYet,
				note: fill(copy.headToHead.summary.needsMeetings, {
					count: MIN_MEETINGS,
				}),
			};

export const summaryItems = (
	view: Pick<H2HView, "teams" | "totals">,
): StatItem[] => [
	{
		label: copy.terms.record.label,
		value: helpers.formatRecord(view.totals),
		note: fill(copy.headToHead.summary.recordNote, {
			winp: helpers.roundWinp(view.totals.winp),
			games: countText(gamesOf(view.totals), copy.league.shared.nouns.game),
		}),
	},
	{
		label: copy.headToHead.columns.margin,
		value: signed(marginOf(view.totals), 1),
		note: copy.headToHead.summary.marginNote,
	},
	matchupItem(copy.headToHead.summary.bestMatchup, extreme(view.teams, true)),
	matchupItem(
		copy.headToHead.summary.toughestMatchup,
		extreme(view.teams, false),
	),
];
