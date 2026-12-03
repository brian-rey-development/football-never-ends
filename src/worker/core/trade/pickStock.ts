import type { TradeTeams } from "../../../common/types/trade.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { breaksPickStock, lockedFirsts } from "./tradeIntent.ts";

// The user may mortgage his own future. An AI GM may not, whoever he trades with.
const isAiTeam = (tid: number) =>
	g.get("spectator") || !g.get("userTids").includes(tid);

// The side of the trade whose AI GM would end up owing more of his own future firsts than the rule allows
export const pickStockOffender = async (
	teams: TradeTeams,
): Promise<0 | 1 | undefined> => {
	const picks = await idb.cache.draftPicks.getAll();
	return ([0, 1] as const).find(
		(i) =>
			isAiTeam(teams[i].tid) &&
			breaksPickStock(picks, teams, (tid) => tid === teams[i].tid),
	);
};

// The firsts an AI GM in this trade may not add to it, so a balanced offer never asks him for one
export const lockedAiFirsts = async (
	teams: TradeTeams,
): Promise<ReadonlySet<number>> => {
	const picks = await idb.cache.draftPicks.getAll();
	return new Set(
		teams
			.filter(({ tid }) => isAiTeam(tid))
			.flatMap(({ tid }) => lockedFirsts(picks, tid)),
	);
};
