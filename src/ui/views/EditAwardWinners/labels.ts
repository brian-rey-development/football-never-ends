import { PLAYER } from "../../../common/constants.ts";
import type { AwardInfoIndividual } from "../../../common/types/awards.ts";
import { getCol } from "../../util/getCols.ts";
import { helpers } from "../../util/helpers.ts";
import type { Award, MyPlayer, Winner } from "./model.ts";
import { statsOf } from "./model.ts";

type StatOverrides = NonNullable<
	AwardInfoIndividual["winner"][number]["statOverrides"]
>;

type Context = {
	award: Award;
	winners: Winner[];
	abbrevsByTid: Record<number, string>;
};

const statRangeOf = (award: Award) => award.statRange ?? "regularSeason";

const overridesByPid = (winners: Winner[]) => {
	const byPid: Record<number, StatOverrides> = {};
	for (const winner of winners) {
		if (winner?.pid !== undefined && winner.statOverrides) {
			byPid[winner.pid] = winner.statOverrides;
		}
	}
	return byPid;
};

// The team a player is credited to in this award, which is the one saved for the current winner and the one that player's stats came from for everyone else
export const tidOf = (
	p: MyPlayer | null | undefined,
	winner: Winner,
	award: Award,
) => {
	if (!p) {
		return PLAYER.DOES_NOT_EXIST;
	}
	if (p.pid === winner?.pid) {
		return winner.tid;
	}
	return p.currentStats[statRangeOf(award)]?.tid ?? p.lastTid;
};

const statsText = (p: MyPlayer, context: Context) => {
	const { award, winners } = context;
	const overrides = overridesByPid(winners)[p.pid];
	const parts = statsOf(award).flatMap((stat) => {
		const value =
			overrides?.[stat] ?? p.currentStats[statRangeOf(award)]?.[stat];
		if (value === undefined) {
			return [];
		}
		const unit = stat === "keyStats" ? "" : ` ${getCol(`stat:${stat}`).title}`;
		return [`${helpers.roundStat(value, stat)}${unit}`];
	});
	return parts.join(", ");
};

export const optionLabel = (p: MyPlayer, winner: Winner, context: Context) => {
	const abbrev = context.abbrevsByTid[tidOf(p, winner, context.award)];
	const tags = [p.pos, ...(abbrev === undefined ? [] : [abbrev])].join(", ");
	const stats = statsText(p, context);
	return `${p.name}${tags ? ` (${tags})` : ""}${stats ? ` ${stats}` : ""}`;
};
