import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";

export type InjuriesView = View<"injuries">;
export type Injured = InjuriesView["injuries"][number];
export type Scope = InjuriesView["season"];

export const isCurrent = (season: Scope) => season === "current";

export const scopeText = (season: Scope, currentSeason: number) =>
	fill(copy.players.shared.seasonContext, {
		season: isCurrent(season) ? currentSeason : season,
	});

export const playerName = (p: Pick<Injured, "firstName" | "lastName">) =>
	`${p.firstName} ${p.lastName}`;

const gamesText = (games: number) =>
	countText(games, copy.players.shared.units.game);

const longest = (injuries: Injured[]) =>
	injuries.reduce<Injured | undefined>(
		(top, p) => (top === undefined || p.games > top.games ? p : top),
		undefined,
	);

const totalGames = (injuries: Injured[]) =>
	injuries.reduce((sum, p) => sum + p.games, 0);

const longestItem = (injuries: Injured[]): StatItem => {
	const top = longest(injuries);
	return {
		label: copy.injuries.summary.longest,
		value: top ? gamesText(top.games) : copy.players.shared.none,
		note: top ? `${playerName(top)}, ${top.type}` : undefined,
	};
};

const ownItem = (injuries: Injured[], userTid: number, current: boolean) => {
	const own = injuries.filter((p) => p.stats.tid === userTid);
	return {
		label: copy.terms.yourTeam.label,
		value:
			own.length === 0
				? copy.players.shared.healthy
				: fill(copy.injuries.summary.ownOut, { count: own.length }),
		note:
			own.length === 0
				? undefined
				: fill(
						current
							? copy.injuries.summary.stillToMiss
							: copy.injuries.summary.missed,
						{ games: gamesText(totalGames(own)) },
					),
	};
};

// Right now the page is a list of who is out; for a past season it is a record of what the injuries cost
export const summaryItems = (
	injuries: Injured[],
	season: Scope,
	userTid: number,
): StatItem[] => {
	const current = isCurrent(season);
	const through = injuries.filter((p) => p.playingThrough).length;
	return [
		{
			label: current ? copy.injuries.outNow : copy.injuries.summary.injuries,
			value: injuries.length,
			note:
				current && through > 0
					? fill(copy.injuries.summary.playingThrough, { count: through })
					: undefined,
		},
		ownItem(injuries, userTid, current),
		current
			? longestItem(injuries)
			: { label: copy.injuries.summary.gamesLost, value: totalGames(injuries) },
	];
};

export const rangeMid = (range: readonly [number, number] | undefined) =>
	range ? (range[0] + range[1]) / 2 : undefined;
