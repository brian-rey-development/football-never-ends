import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import makeItWork from "./makeItWork.ts";
import summary from "./summary.ts";
import get from "./get.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";

const isTradeChanged = (teams: TradeTeams, teams0: TradeTeams) =>
	([0, 1] as const).some(
		(i) =>
			teams[i].tid !== teams0[i].tid ||
			teams[i].pids.toString() !== teams0[i].pids.toString() ||
			teams[i].dpids.toString() !== teams0[i].dpids.toString(),
	);

const CANT_AFFORD = "I can't afford to give up so much.";

const saveProposal = async (teams: TradeTeams) => {
	const tr = await get();
	tr.teams = teams;
	await idb.cache.trade.put(tr);
};

const SALARY_CAP_REPLY =
	"Something like this would work if you can figure out how to get it done without breaking the salary cap rules.";

const gmMessage = (tid: number, text: string) =>
	`${g.get("teamInfoCache")[tid]?.region} GM: "${text}"`;

/**
 * Make a trade work
 *
 * This should be called for a trade negotiation, as it will update the trade objectStore.
 *
 * @memberOf core.trade
 * @return {Promise.string} Resolves to a string containing a message to be displayed to the user, as if it came from the AI GM.
 */
const makeItWorkTrade = async () => {
	const { teams: teams0 } = await get();
	const teams = await makeItWork(helpers.deepCopy(teams0), {
		holdUserConstant: false,
		valueChangeCalculator: new ValueChangeCalculator(),
	});

	if (!teams) {
		return { changed: false, message: gmMessage(teams0[1].tid, CANT_AFFORD) };
	}
	// Store AI's proposed trade in database, if it's different
	const s = await summary(teams, { withOvr: false });
	const updated = isTradeChanged(teams, teams0);
	if (updated) {
		await saveProposal(teams);
	}

	const reply = s.warning ? SALARY_CAP_REPLY : "How does this sound?";
	return { changed: updated, message: gmMessage(teams[1].tid, reply) };
};

export default makeItWorkTrade;
