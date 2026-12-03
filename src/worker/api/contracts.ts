import { PHASE } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import { toUI } from "../util/toUI.ts";
import type { Player } from "../../common/types/player.ts";
import { assertDefined } from "../../common/utils.ts";
import { estimateOf, loadScouting } from "../views/footballMarket/index.ts";
import { generateContractOptions } from "../core/contractNegotiation/generateContractOptions.ts";
import { randomizeContracts as randomizeContractsCore } from "../core/contract/randomizeContracts.ts";
import accept from "../core/contractNegotiation/accept.ts";
import afterAccept from "../core/contractNegotiation/afterAccept.ts";
import cancel from "../core/contractNegotiation/cancel.ts";
import get from "../core/contractNegotiation/get.ts";
import { format } from "../core/player/format/index.ts";
import moodInfos from "../core/player/moodInfos.ts";
import { getFormatted } from "../core/team/getFormatted.ts";
import getPayroll from "../core/team/getPayroll.ts";

const acceptContractNegotiation = async ({
	pid,
	amount,
	exp,
}: {
	pid: number;
	amount: number;
	exp: number;
}) => {
	const negotiation = await get(pid);
	if (typeof negotiation === "string") {
		return negotiation;
	}

	const response = await accept({
		negotiation,
		amount,
		exp,
		dryRun: false,
	});

	// string response is an error message
	if (typeof response === "string") {
		return response;
	}

	// Only do this if there was no error, and don't await because it makes the UI slow
	void afterAccept(negotiation.tid);

	return local.undoLog.add(response, [
		"advanceDay",
		"leagueChange",
		"newPhase",
	]);
};

const cancelContractNegotiation = async (pid: number) => {
	await cancel(pid);

	const tid = g.get("userTid");

	await toUI("realtimeUpdate", [["playerMovement"]]);

	return local.undoLog.add(async () => {
		await idb.cache.negotiations.add({
			pid,
			tid,
			resigning: true,
		});

		void toUI("realtimeUpdate", [["playerMovement"]]);

		return true;
	}, ["advanceDay", "leagueChange", "newPhase"]);
};

// Football shows scouted ranges instead of the single fuzzed rating
const footballEstimateOf = async (p: Player) => {
	await loadScouting();
	return estimateOf(p);
};

const getNegotiationProps = async (pid: number) => {
	const userTid = g.get("userTid");

	const negotiation = await get(pid);
	if (typeof negotiation === "string") {
		return negotiation;
	}

	const p2 = await idb.cache.players.get(negotiation.pid);
	let pFiltered;
	if (p2) {
		pFiltered = await format(p2, {
			attrs: [
				"pid",
				"tid",
				"name",
				"age",
				"contract",
				"face",
				"imgURL",
				"watch",
			],
			ratings: ["ovr", "pot"],
			season: g.get("season"),
			fuzz: true,
		});
	}

	// This can happen if a negotiation is somehow started with a retired player, or a player was deleted
	if (!pFiltered || !p2) {
		await cancel(negotiation.pid);
		return "Invalid negotiation. Please try again.";
	}

	const p = {
		...pFiltered,
		mood: await moodInfos(p2),
	};

	const contractOptions = await generateContractOptions(
		negotiation,
		{
			amount: p.mood.user.contractAmount / 1000,
			exp: p.contract.exp,
		},
		p.ratings.ovr,
	);
	if (contractOptions.length === 0 && g.get("phase") === PHASE.RESIGN_PLAYERS) {
		const t = await idb.cache.teams.get(userTid);
		if (
			t &&
			t.firstSeasonAfterExpansion !== undefined &&
			t.firstSeasonAfterExpansion - 1 === g.get("season")
		) {
			contractOptions.push({
				exp: g.get("season") + 1,
				years: 1,
				amount: p.mood.user.contractAmount / 1000,
				smallestAmount: true,
			});
		}
	}

	const payroll = await getPayroll(userTid);

	const t = await getFormatted({
		tid: g.get("userTid"),
		attrs: ["colors", "jersey"],
	});
	assertDefined(t);

	return {
		capSpace: (g.get("salaryCap") - payroll) / 1000,
		challengeNoRatings: g.get("challengeNoRatings"),
		contractOptions,
		footballEstimate: await footballEstimateOf(p2),
		salaryCapType: g.get("salaryCapType"),
		payroll: payroll / 1000,
		p,
		resigning: negotiation.resigning,
		salaryCap: g.get("salaryCap") / 1000,
		t,
	};
};

type ReSignRequest = {
	pid: number;
	mood: { user: { willing: boolean; contractAmount: number } };
	contract: { exp: number };
};

const reSignAll = async (players: ReSignRequest[]) => {
	const userTid = g.get("userTid");
	let negotiations = await idb.cache.negotiations.getAll();

	// For Multi Team Mode, might have other team's negotiations going on
	negotiations = negotiations.filter(
		(negotiation) => negotiation.tid === userTid,
	);

	const undoFunctions: (() => Promise<boolean>)[] = [];

	if (negotiations.length > 0) {
		for (const negotiation of negotiations) {
			const p = players.find((p) => p.pid === negotiation.pid);

			if (p && p.mood.user.willing) {
				const response = await accept({
					negotiation,
					amount: p.mood.user.contractAmount,
					exp: p.contract.exp,
					dryRun: false,
				});

				if (typeof response === "string") {
					// Undo any signings that already happened, so a partial failure doesn't leave some players signed with no way to undo it
					for (const undo of undoFunctions.toReversed()) {
						await undo();
					}
					return response;
				} else {
					undoFunctions.push(response);
				}
			}
		}

		await afterAccept(userTid);
	}

	return local.undoLog.add(async () => {
		const values = await Promise.all(undoFunctions.map((undo) => undo()));
		return values.every((value) => value === true);
	}, ["advanceDay", "leagueChange", "newPhase"]);
};

const randomizeContracts = async () => {
	await randomizeContractsCore();
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

export const contractsApi = {
	acceptContractNegotiation,
	cancelContractNegotiation,
	getNegotiationProps,
	reSignAll,
	randomizeContracts,
};

type ContractsApi = typeof contractsApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends ContractsApi {}
}
