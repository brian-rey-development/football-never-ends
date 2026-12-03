import type { Executive } from "../../../../common/executiveTypes.ts";
import type { TradeTeams } from "../../../../common/types/trade.ts";
import { idb } from "../../../db/idb.ts";
import { getCurrentContract } from "../../../../common/contracts.ts";
import { getPayrollAmount } from "../../contract/index.ts";
import processTrade from "../../trade/processTrade.ts";
import { openTenureOn } from "../kernel/tenure.ts";

export const rosterOf = (tid: number) =>
	idb.cache.players.indexGetAll("playersByTid", tid);

// Payrolls sit near the hard cap, so a trade between two first-listed players can break it. Min contract players keep the swap cap neutral.
export const cheapestOf = async (tid: number) => {
	const players = await rosterOf(tid);
	return players.toSorted(
		(a, b) =>
			getPayrollAmount(getCurrentContract(a)!) -
			getPayrollAmount(getCurrentContract(b)!),
	)[0]!;
};

export const picksOf = (tid: number) =>
	idb.cache.draftPicks.indexGetAll("draftPicksByTid", tid);

export const gmOf = async (tid: number): Promise<Executive> => {
	const all = await idb.cache.executives.getAll();
	return all.find((gm) => openTenureOn(gm, tid) !== undefined)!;
};

export type Side = { tid: number; pids: number[]; dpids?: number[] };

const toTeam = ({ tid, pids, dpids = [] }: Side) => ({
	tid,
	pids,
	dpids,
	pidsExcluded: [],
	dpidsExcluded: [],
});

export const makeTrade = (a: Side, b: Side, options?: { dv?: number }) => {
	const teams: TradeTeams = [toTeam(a), toTeam(b)];
	return processTrade(teams, undefined, options);
};
