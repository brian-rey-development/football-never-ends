import { PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import clear from "./clear.ts";
import processTrade from "./processTrade.ts";
import summary from "./summary.ts";
import get from "./get.ts";
import { idb } from "../../db/idb.ts";
import { hashSavedTrade } from "../../../common/hashSavedTrade.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import { getTradeBlockedReason } from "../../../common/transactionPhases.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import { runHook } from "../executive/index.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";

const getRejectionMessage = (dv: number) => {
	// Return a different rejection message based on how close we are to a deal. When dv < 0, the closer to 0, the better the trade for the AI.
	if (dv > -2) {
		return "Close, but not quite good enough.";
	}
	if (dv > -5) {
		return "That's not a good deal for me.";
	}
	return "What, are you crazy?!";
};

const autoSortRosters = async (tids: [number, number]) => {
	for (const tid of tids) {
		const t = await idb.cache.teams.get(tid);
		const onlyNewPlayers =
			g.get("userTids").includes(tid) &&
			!g.get("spectator") &&
			t &&
			!t.keepRosterSorted;

		await rosterAutoSort(tid, onlyNewPlayers);
	}
};

const getBlockedMessage = (
	tradeBlockedReason: NonNullable<ReturnType<typeof getTradeBlockedReason>>,
) =>
	`Error! You're not allowed to make trades ${
		tradeBlockedReason === "phase" &&
		g.get("phase") === PHASE.AFTER_TRADE_DEADLINE
			? "after the trade deadline"
			: "now"
	}.`;

const getTids = (teams: TradeTeams): [number, number] => [
	teams[0].tid,
	teams[1].tid,
];

const acceptTrade = async (teams: TradeTeams, dv: number) => {
	const hash = hashSavedTrade(teams);
	const undo = await processTrade(teams, hash, { dv });
	await idb.cache.savedTrades.delete(hash);
	await clear();
	await autoSortRosters(getTids(teams));

	return {
		accepted: true as const,
		message: 'Trade accepted! "Nice doing business with you!"',
		undo,
	};
};

const rejectTrade = async (tids: [number, number], dv: number) => {
	const message = getRejectionMessage(dv);

	// In multi-team mode the other side can be one of the user's own teams, which
	// has no AI GM to hold a grudge
	if (!g.get("userTids").includes(tids[1])) {
		await runHook("onTradeRejected", { aiTid: tids[1], dv });
	}

	return {
		accepted: false as const,
		message: `Trade rejected! "${message}"`,
	};
};

type ProposeResult =
	| Awaited<ReturnType<typeof acceptTrade>>
	| { accepted: false; message: string | null; undo?: undefined };

const getCurrentTradeBlock = () =>
	getTradeBlockedReason({
		challengeNoTrades: g.get("challengeNoTrades"),
		gameOver: g.get("gameOver"),
		otherTeamsWantToHire: g.get("otherTeamsWantToHire"),
		phase: g.get("phase"),
		spectator: g.get("spectator"),
	});

const evaluateForAi = (teams: TradeTeams) =>
	new ValueChangeCalculator().evaluate({
		tid: teams[1].tid,
		pidsAdd: teams[0].pids,
		pidsRemove: teams[1].pids,
		dpidsAdd: teams[0].dpids,
		dpidsRemove: teams[1].dpids,
		tradingPartnerTid: g.get("userTid"),
	});

// Proposes the current trade after checking that every player is on the team the trade says. forceTrade, as in God Mode, accepts it whatever the AI thinks
const propose = async (forceTrade: boolean = false): Promise<ProposeResult> => {
	const blocked = getCurrentTradeBlock();
	if (blocked) {
		return { accepted: false as const, message: getBlockedMessage(blocked) };
	}

	const { teams } = await get();

	// The summary will return a warning if there is a problem. In that case, that warning will already be pushed to the user so there is no need to return a redundant message here.
	const s = await summary(teams, { withOvr: false });
	if (s.warning && !forceTrade) {
		return { accepted: false as const, message: null };
	}

	const dv = await evaluateForAi(teams);
	return dv > 0 || forceTrade
		? acceptTrade(teams, dv)
		: rejectTrade(getTids(teams), dv);
};

export default propose;
