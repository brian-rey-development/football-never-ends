import { PLAYER, PHASE } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { FlatContractInfo } from "../../common/types/contract.ts";
import type { PlayerWithoutKey, Player } from "../../common/types/player.ts";
import { getCurrentContract } from "../../common/contracts.ts";
import {
	contractToSummary,
	getContractSummary,
	getRemainingContractSeasons,
	isFlatContract,
} from "../core/contract/index.ts";
import { getContractStartSeason } from "../util/getContractStartSeason.ts";
import { defineView } from "../util/defineView.ts";
import { orderBy } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import { upgradeFace } from "../util/face.ts";
import type { RouteParams } from "@fne/contract";
import generate from "../core/player/generate.ts";
import playerName from "../core/player/name.ts";
import pos from "../core/player/pos.ts";

const processInputs = (params: RouteParams<"customizePlayer">) => {
	let pid: number | null = null;
	if (params.pid !== undefined) {
		pid = Number.parseInt(params.pid);
		if (Number.isNaN(pid) || pid < 0) {
			pid = null;
		}
	}

	let type: "clone" | undefined;
	if (params.type === "clone" && pid !== null) {
		type = "clone";
	}

	return {
		pid,
		type,
	};
};

export const formatPlayerRelativesList = (p: Player) => {
	const firstSeason = p.ratings[0].season;
	const lastSeason = last(p.ratings).season;

	return {
		pid: p.pid,
		firstName: p.firstName,
		lastName: p.lastName,
		firstSeason,
		lastSeason,
	};
};

export const finalizePlayersRelativesList = (
	players: ReturnType<typeof formatPlayerRelativesList>[],
) => {
	return orderBy(players, [
		"lastName",
		"firstName",
		"firstSeason",
		"lastSeason",
	]);
};

export default defineView({
	id: "customizePlayer",
	processInputs,
	load: async ({ inputs, updateEvents }) => {
		if (!g.get("godMode") && inputs.pid === null) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				errorMessage:
					"You can't create new players unless you enable God Mode.",
			};
			return returnValue;
		}

		if (updateEvents.has("firstRun")) {
			const teams = (await idb.cache.teams.getAll())
				.filter((t) => !t.disabled)
				.map((t) => {
					return {
						tid: t.tid,
						text: `${t.region} ${t.name}`,
					};
				});

			let appearanceOption;
			let originalTid;

			// What's shown in the contract fields, which is the current contract or contract demand
			let contract: FlatContractInfo | undefined;

			// Seasons of the current contract that can still be edited, for editing different amounts in different seasons
			let contractSeasons: { start: number; amounts: number[] } | undefined;

			// Usually only players on a team, but also players in a fantasy draft who were on a team, see getCurrentContract
			let hasCurrentContract = false;

			let p: PlayerWithoutKey;
			if (inputs.pid === null) {
				// Generate new player as basis
				const name = await playerName();
				p = generate(
					PLAYER.FREE_AGENT,
					20,
					g.get("phase") <= PHASE.DRAFT ? g.get("season") - 1 : g.get("season"),
					false,
					name,
				);
				appearanceOption = "Cartoon Face";
				p.imgURL = "http://";
				contract = p.contractDemand;
			} else {
				// Load a player to edit
				const p2 = await idb.merged.players.get(inputs.pid);

				if (!p2) {
					// https://stackoverflow.com/a/59923262/786644
					const returnValue = {
						errorMessage: "Player not found.",
					};
					return returnValue;
				}

				// Copy because the player is edited below
				p = helpers.deepCopy(p2);

				contract = getContractSummary(p2);

				// Seasons that were already paid can't be changed
				const currentContract = getCurrentContract(p2);
				if (currentContract) {
					hasCurrentContract = true;
					const remaining = getRemainingContractSeasons(currentContract);
					if (remaining.amounts.length > 0) {
						contractSeasons = remaining;

						// The amount shown for a flat contract is what it is changed to starting at the first season that can still be edited, so show what it is then. That's different than the summary amount after the regular season, when the summary is still for this season.
						contract = {
							...contractToSummary(currentContract),
							amount: remaining.amounts[0]!,
						};
					}
				}

				await upgradeFace(p);

				if (p.imgURL.length > 0) {
					appearanceOption = "Image URL";
				} else {
					appearanceOption = "Cartoon Face";
					p.imgURL = "http://";
				}

				originalTid = p.tid;

				if (inputs.type === "clone") {
					delete p.pid;
					p.awards = [];
					p.stats = [];
					p.draft = {
						...p.draft,
						round: 0,
						pick: 0,
						tid: -1,
						originalTid: -1,
						pot: 0,
						ovr: 0,
						skills: [],
					};
					p.contracts = [];
					delete p.owedByTids;
					contractSeasons = undefined;
					hasCurrentContract = false;
				}
			}

			const currentPlayers = await idb.cache.players.getAll();
			const pids = new Set(currentPlayers.map((p) => p.pid));

			for (const relative of p.relatives) {
				if (!pids.has(relative.pid)) {
					const pRelative = await idb.merged.players.get(relative.pid);
					if (pRelative) {
						currentPlayers.push(pRelative);
					}
				}
			}

			const playersRelativesList = finalizePlayersRelativesList(
				currentPlayers.map(formatPlayerRelativesList),
			);

			const initialAutoPos = pos(last(p.ratings));

			contract ??= {
				amount: g.get("minContract"),
				exp: g.get("season"),
			};

			// For a new contract, the seasons of the flat contract
			if (!contractSeasons) {
				const start = getContractStartSeason();
				const amounts = [];
				for (let s = start; s <= Math.max(contract.exp, start); s++) {
					amounts.push(contract.amount);
				}
				contractSeasons = { start, amounts };
			}

			return {
				appearanceOption,
				contract,
				contractSeasons,
				contractVariable: !isFlatContract(contractSeasons),
				hasCurrentContract,
				initialAutoPos,
				originalTid,
				p,
				playerMoodTraits: g.get("playerMoodTraits"),
				playersRelativesList,
				teams,
			};
		}
	},
});
