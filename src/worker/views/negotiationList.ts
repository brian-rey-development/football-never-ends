import { PLAYER } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import type { FootballMarket } from "../../common/footballMarket.ts";
import type { Player } from "../../common/types/player.ts";
import {
	contractExp,
	lastSalary,
	isRookieDeal,
	loadScouting,
	marketRow,
	moodOf,
	userPositions,
} from "./footballMarket/index.ts";
import getPayroll from "../core/team/getPayroll.ts";
import { getNegotiationPids } from "../core/contractNegotiation/negotiationPids.ts";

const getFootballNegotiations = async (
	players: Player[],
): Promise<FootballMarket> => {
	await loadScouting();
	return {
		players: await Promise.all(
			players.map(async (p) =>
				marketRow(p, {
					...(await moodOf(p)),
					currentMood: undefined,
					exp: contractExp(p),
					salary: lastSalary(p),
					rookie: isRookieDeal(p),
				}),
			),
		),
		positions: await userPositions(),
	};
};

export default defineView({
	id: "negotiationList",
	load: async () => {
		const userTid = g.get("userTid");

		const negotiationPids = await getNegotiationPids(userTid);

		const userPlayersAll = await idb.cache.players.indexGetAll(
			"playersByTid",
			userTid,
		);
		const playersAll = (
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
		).filter((p) => negotiationPids.has(p.pid));

		const footballMarket = await getFootballNegotiations(playersAll);

		const payroll = await getPayroll(userTid);
		const capSpace = (g.get("salaryCap") - payroll) / 1000;

		return {
			capSpace,
			footballMarket,
			draftPickAutoContract: g.get("draftPickAutoContract"),
			numRosterSpots: g.get("maxRosterSize") - userPlayersAll.length,
			payroll: payroll / 1000,
		};
	},
});
