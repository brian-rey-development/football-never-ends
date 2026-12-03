import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Phase } from "../../common/types/phase.ts";
import type { Player } from "../../common/types/player.ts";
import { defineView } from "../util/defineView.ts";
import { groupByUnique } from "../../common/utils.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import type { RouteParams } from "@fne/contract";
import helpers from "../util/helpers.ts";
import { validateSeason } from "../util/processInputs.ts";
import type { FootballMarket } from "../../common/footballMarket.ts";
import {
	contractExp,
	loadScouting,
	marketRow,
	moodOf,
	userPositions,
	withScouting,
} from "./footballMarket/index.ts";
import { formatAll } from "../core/player/format/index.ts";
import moodInfos from "../core/player/moodInfos.ts";
import getPayroll from "../core/team/getPayroll.ts";

const processInputs = (params: RouteParams<"freeAgents">) => {
	if (g.get("phase") === PHASE.RESIGN_PLAYERS) {
		return {
			redirectUrl: helpers.leagueUrl(["negotiation"]),
		};
	}

	let season: number | "current";
	if (params.season && params.season !== "current") {
		season = validateSeason(params.season);
	} else {
		season = "current";
	}

	let type: "available" | "signed" | "both";
	if (season !== "current") {
		// If this is a previous season, force type to be "both" because "available" will be none and "both" looks better when switching to current season than "signed"
		type = "both";
	} else if (params.type === "signed") {
		type = "signed";
	} else if (params.type === "both") {
		type = "both";
	} else {
		type = "available";
	}

	return {
		season,
		type,
	};
};

// Call this after player.formatAll, with the raw player objects that were passed to player.formatAll. getContractAmount can override the contract amount used for each player's mood
export const addMood = async <T extends { pid: number }>(
	players: T[],
	playersRaw: Player[],
	getContractAmount?: (p: T) => number,
) => {
	const playersRawByPid = groupByUnique(playersRaw, "pid");

	const output: (T & {
		mood: Awaited<ReturnType<typeof moodInfos>>;
	})[] = [];
	for (const p of players) {
		const pRaw = playersRawByPid[p.pid];
		if (!pRaw) {
			throw new Error(`Raw player not found for pid ${p.pid}`);
		}

		output.push({
			...p,
			mood: await moodInfos(pRaw, {
				contractAmount: getContractAmount?.(p),
			}),
		});
	}

	return output;
};

export const FREE_AGENT_STATS = ["gp", "keyStats", "av"] as const;

const isSeason = (
	freeAgencySeason: number,
	toCheck: {
		season: number;
		phase: Phase;
	},
) => {
	return (
		(toCheck.season === freeAgencySeason && toCheck.phase >= PHASE.PLAYOFFS) ||
		(toCheck.season === freeAgencySeason + 1 && toCheck.phase < PHASE.PLAYOFFS)
	);
};

type FreeAgentTransaction = Extract<
	NonNullable<Player["transactions"]>[number],
	{ type: "freeAgent" }
>;

const getPlayers = async (
	season: number | "current",
	freeAgencySeason: number,
	type: "both" | "available" | "signed",
) => {
	let available: Player[] = [];
	let signed: Player[] = [];
	let user: Player[] = [];

	if (season === "current") {
		user = await idb.cache.players.indexGetAll(
			"playersByTid",
			g.get("userTid"),
		);

		if (type !== "signed") {
			available = await idb.cache.players.indexGetAll(
				"playersByTid",
				PLAYER.FREE_AGENT,
			);
		}

		if (type !== "available") {
			signed = await idb.cache.players.getAll();
		}

		if (type === "both") {
			// Ensure players don't appear both available and signed, like they were signed and then released again
			const availablePids = new Set(available.map((p) => p.pid));
			signed = signed.filter((p) => !availablePids.has(p.pid));
		}
	} else {
		if (type !== "available") {
			signed = await idb.merged.players.getAll({ activeSeason: season });
		}
	}

	const signedWithTransactions: {
		p: Player;
		freeAgentTransaction: FreeAgentTransaction;
	}[] = [];
	for (const p of signed) {
		const freeAgentTransaction = p.transactions?.findLast(
			(row): row is FreeAgentTransaction =>
				row.type === "freeAgent" && isSeason(freeAgencySeason, row),
		);
		if (freeAgentTransaction) {
			signedWithTransactions.push({ p, freeAgentTransaction });
		}
	}

	return {
		available,
		signed: signedWithTransactions,
		user,
	};
};

type PlayersByType = Awaited<ReturnType<typeof getPlayers>>;

// The contract a signed free agent agreed to, from the signing event. Older leagues may not have stored it
const signedContract = async (transaction: FreeAgentTransaction) => {
	const event =
		transaction.eid === undefined
			? undefined
			: await idb.merged.events.get(transaction.eid);
	return event && event.type === "freeAgent" && event.contract
		? { amount: event.contract.amount, exp: event.contract.exp }
		: { amount: 0, exp: transaction.season };
};

const getFootballFreeAgents = async (
	playersByType: PlayersByType,
	pastSeason: number | undefined,
): Promise<FootballMarket> => {
	await loadScouting();
	const available = await Promise.all(
		playersByType.available.map(async (p) =>
			marketRow(p, {
				...(await moodOf(p)),
				currentMood: undefined,
				exp: contractExp(p),
			}),
		),
	);
	const signed = await Promise.all(
		playersByType.signed.map(async ({ p, freeAgentTransaction }) => {
			const contract = await signedContract(freeAgentTransaction);
			return marketRow(p, {
				asking: contract.amount,
				exp: contract.exp,
				asOf: pastSeason,
				signing: {
					tid: freeAgentTransaction.tid,
					phase: freeAgentTransaction.phase,
				},
			});
		}),
	);
	return {
		players: [
			...(await withScouting(playersByType.available, available)),
			...signed,
		],
		positions: await userPositions(),
	};
};

type FreeAgentType = "both" | "available" | "signed";

// Football's market always shows this offseason's signings beside it, so the current market loads both
const footballType = (
	season: number | "current",
	type: FreeAgentType,
): FreeAgentType => (season === "current" && type !== "signed" ? "both" : type);

export default defineView({
	id: "freeAgents",
	processInputs,
	load: async ({ inputs: { season, type }, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			season === "current" ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.FREE_AGENCY) ||
			season !== prevInputs?.season ||
			type !== prevInputs?.type
		) {
			const userTid = g.get("userTid");

			let freeAgencySeason;
			if (season === "current") {
				if (g.get("phase") >= PHASE.PLAYOFFS) {
					freeAgencySeason = g.get("season");
				} else {
					freeAgencySeason = g.get("season") - 1;
				}
			} else {
				// Starting free agency in season, up until right before free agency in season + 1
				freeAgencySeason = season;
			}

			const payroll = await getPayroll(userTid);
			const playersByType = await getPlayers(
				season,
				freeAgencySeason,
				footballType(season, type),
			);
			const capSpace = (g.get("salaryCap") - payroll) / 1000;

			const footballMarket = await getFootballFreeAgents(
				playersByType,
				season === "current" ? undefined : freeAgencySeason,
			);

			const userPlayers = await formatAll(playersByType.user, {
				attrs: [],
				ratings: ["pos"],
				stats: [],
				season: g.get("season"),
			});

			return {
				capSpace,
				footballMarket,
				challengeNoFreeAgents: g.get("challengeNoFreeAgents"),
				freeAgencySeason,
				numRosterSpots: g.get("maxRosterSize") - userPlayers.length,
				payroll: payroll / 1000,
				season,
				stats: FREE_AGENT_STATS,
				type,
				userPlayers,
			};
		}
	},
});
