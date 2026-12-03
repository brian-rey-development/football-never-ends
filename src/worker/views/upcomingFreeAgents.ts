import {
	getContractSummaryOrThrow,
	getOwedContracts,
	getPayrollAmount,
} from "../core/contract/index.ts";
import { getContractExp, getCurrentContract } from "../../common/contracts.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { FREE_AGENT_STATS } from "./freeAgents.ts";
import type { RouteParams } from "@fne/contract";
import { getSeasonState, validateSeason } from "../util/processInputs.ts";
import { getFirstUpcomingFreeAgentsSeason } from "../../common/seasons.ts";
import type { FootballMarket } from "../../common/footballMarket.ts";
import type { Player } from "../../common/types/player.ts";
import {
	loadScouting,
	marketRow,
	moodOf,
	userPositions,
	withScouting,
} from "./footballMarket/index.ts";
import genContract from "../core/player/genContract.ts";
import getPayroll from "../core/team/getPayroll.ts";

const processInputs = (params: RouteParams<"upcomingFreeAgents">) => {
	const firstSeason = getFirstUpcomingFreeAgentsSeason(getSeasonState());

	return {
		season: Math.max(validateSeason(params.season), firstSeason),
	};
};

// Each player's ask is what he would want from the user's team at the end of his contract, with no randomness. Its length is not projected, so the page leaves it out
const getFootballUpcoming = async (
	playersRaw: Player[],
	season: number,
): Promise<FootballMarket> => {
	await loadScouting();
	const players = await Promise.all(
		playersRaw.map(async (p) => {
			const desired = genContract(p, false);
			return marketRow(p, {
				...(await moodOf(p, desired.amount)),
				exp: desired.exp + season - g.get("season"),
				salary: getContractSummaryOrThrow(p).amount,
			});
		}),
	);
	return {
		players: await withScouting(playersRaw, players),
		positions: await userPositions(),
	};
};

// What leaves the user's payroll when contracts end after the season, released players' contracts included, in thousands
const getExpiringAmount = async (tid: number, season: number) => {
	let total = 0;
	for (const p of await idb.cache.players.indexGetAll("playersByTid", tid)) {
		const contract = getCurrentContract(p);
		if (contract && getContractExp(contract) === season) {
			total += getPayrollAmount(contract, season);
		}
	}
	for (const { contract } of await getOwedContracts(tid)) {
		if (getContractExp(contract) === season) {
			total += getPayrollAmount(contract, season);
		}
	}
	return total;
};

export default defineView({
	id: "upcomingFreeAgents",
	processInputs,
	load: async ({ inputs }) => {
		const stats = FREE_AGENT_STATS;

		const showActualFreeAgents =
			g.get("phase") === PHASE.RESIGN_PLAYERS &&
			g.get("season") === inputs.season;

		const playersRaw = showActualFreeAgents
			? await idb.merged.players.getAll({ tid: PLAYER.FREE_AGENT })
			: await idb.merged.players.getAll(
					{ tid: [0, Infinity] },
					{ filter: (p) => getContractSummaryOrThrow(p).exp === inputs.season },
				);
		const footballMarket = await getFootballUpcoming(playersRaw, inputs.season);

		const projectedPayroll = await getPayroll(g.get("userTid"), inputs.season);
		const projectedCapSpace = g.get("salaryCap") - projectedPayroll;
		const expiringAmount = await getExpiringAmount(
			g.get("userTid"),
			inputs.season,
		);

		return {
			expiringAmount,
			footballMarket,
			projectedCapSpace,
			season: inputs.season,
			stats,
		};
	},
});
