import type { FlatContractInfo } from "../../common/types/contract.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { Conditions } from "../../common/types/env.ts";
import type {
	Player,
	PlayerWithoutKey,
	Relative,
} from "../../common/types/player.ts";
import { last } from "@fne/kernel";
import { actualPhase } from "../util/actualPhase.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../core/player/getNumPlayersTradedAwayNormalized.ts";
import {
	addContract,
	createContract,
	refreshGuarantee,
	setGuarantee,
	endContract,
	updateOwedByTids,
} from "../core/contract/index.ts";
import { getCurrentContract } from "../../common/contracts.ts";
import { getContractStartSeason } from "../util/getContractStartSeason.ts";
import { recomputeLocalUITeamOvrs } from "../util/recomputeLocalUITeamOvrs.ts";
import addRatingsRow from "../core/player/addRatingsRow.ts";
import addToFreeAgents from "../core/player/addToFreeAgents.ts";
import develop from "../core/player/develop.ts";
import genJerseyNumber from "../core/player/genJerseyNumber.ts";
import retire from "../core/player/retire.ts";
import setJerseyNumber from "../core/player/setJerseyNumber.ts";
import updateValues from "../core/player/updateValues.ts";

// Apply the contract from the Customize Player form, which is the player's current contract or contract demand. p.contracts must be the player's actual contracts, not the ones sent from the UI. contractSeasons is for a contract with different amounts in different seasons, starting at the first season that can still be edited.
const applyCustomizedContract = (
	p: PlayerWithoutKey,
	originalTid: number | undefined,
	contractInput: FlatContractInfo,
	contractSeasons: CustomizedContractSeasons | undefined,
) => {
	if (contractSeasons && contractSeasons.amounts.length === 0) {
		throw new Error("Contract must have at least one season");
	}

	const prevCurrentContract =
		originalTid !== undefined
			? getCurrentContract({
					contractDemand: p.contractDemand,
					contracts: p.contracts,
					tid: originalTid,
				})
			: undefined;

	// Retiring or moving off his team ends his contract, unless it was already fully paid. Nobody pays the rest of it.
	const endPrevCurrentContract = () => {
		if (prevCurrentContract) {
			endContract(prevCurrentContract, {
				season: g.get("season"),
				phase: g.get("phase"),
			});
		}
	};

	if (p.tid === PLAYER.RETIRED) {
		endPrevCurrentContract();
		return;
	}

	const setContractDemand = () => {
		if (contractSeasons) {
			throw new Error(
				"A contract demand can't have different amounts in different seasons",
			);
		}
		p.contractDemand = {
			...p.contractDemand,
			amount: contractInput.amount,
			exp: contractInput.exp,
		};
	};

	if (prevCurrentContract) {
		// Moving him off his team ends his contract. Otherwise, like if he's traded to another team or stays in a fantasy draft (see getCurrentContract), he keeps it.
		if (p.tid < 0 && p.tid !== originalTid) {
			setContractDemand();
			endPrevCurrentContract();
			return;
		}

		// Keep seasons that were already paid, and change the rest
		const firstEditableSeason = Math.max(
			prevCurrentContract.start,
			getContractStartSeason(),
		);
		const amounts = prevCurrentContract.amounts.slice(
			0,
			firstEditableSeason - prevCurrentContract.start,
		);

		if (contractSeasons) {
			checkContractSeasonsStart(contractSeasons, firstEditableSeason);
			amounts.push(...contractSeasons.amounts);
		} else {
			for (let s = firstEditableSeason; s <= contractInput.exp; s++) {
				amounts.push(contractInput.amount);
			}
		}

		if (amounts.length > 0) {
			prevCurrentContract.amounts = amounts;
			refreshGuarantee(prevCurrentContract, p.draft.round);
		}
		return;
	}

	// Moving onto a team, so he needs a contract. A player who was already on a team without one is an unsigned draft pick, who keeps his contract demand.
	const fromTeam = originalTid !== undefined && originalTid >= 0;
	if (p.tid >= 0 && !fromTeam) {
		const contract = createContract({
			contract: contractSeasons
				? {
						amount: contractSeasons.amounts[0]!,
						exp: contractSeasons.start + contractSeasons.amounts.length - 1,
					}
				: contractInput,
			type: "unknown",
		});
		if (contractSeasons) {
			checkContractSeasonsStart(contractSeasons, contract.start);
			contract.amounts = contractSeasons.amounts;
			setGuarantee(contract, p.draft.round);
		}
		addContract(p, contract);
		return;
	}

	// Free agent, draft prospect, or unsigned draft pick
	setContractDemand();
};

type CustomizedContractSeasons = {
	start: number;
	amounts: number[];
};

// The UI shows seasons starting from when the form was loaded, which could be out of date, like if the phase changed since then
const checkContractSeasonsStart = (
	contractSeasons: CustomizedContractSeasons,
	start: number,
) => {
	if (contractSeasons.start !== start) {
		throw new Error(
			`Contract seasons start in ${contractSeasons.start}, but the first season that can be edited is ${start}. Reload the page and try again.`,
		);
	}
};

const upsertCustomizedPlayer = async (
	{
		p: pInput,
		contractSeasons,
		originalTid,
		season,
		recomputePosOvrPot,
	}: {
		p: PlayerWithoutKey & {
			// The contract fields in the form
			contract: FlatContractInfo;
		};

		// If the form has different amounts in different seasons
		contractSeasons: CustomizedContractSeasons | undefined;

		originalTid: number | undefined;
		season: number;
		recomputePosOvrPot: boolean;
	},
	conditions: Conditions,
): Promise<number> => {
	const { contract: contractInput, ...p } = pInput;

	if (p.tid >= 0) {
		const t = await idb.cache.teams.get(p.tid);
		if (!t) {
			throw new Error("Invalid tid");
		}

		if (t.retiredJerseyNumbers) {
			const retiredJerseyNumbers = t.retiredJerseyNumbers.map(
				(row) => row.number,
			);
			const jerseyNumber = helpers.getJerseyNumber(p);
			if (jerseyNumber && retiredJerseyNumbers.includes(jerseyNumber)) {
				throw new Error(
					`Jersey number "${jerseyNumber}" is retired by the ${t.region} ${t.name}. Either un-retire it at Team > History or pick a new number.`,
				);
			}
		}

		delete p.numPlayersTradedAwayNormalized;

		// When switching teams, reset some stuff, especially ptModifier
		if (p.tid !== originalTid) {
			p.numDaysFreeAgent = 0;
			p.gamesUntilTradable = 0;
			p.ptModifier = 1;
		}
	}

	// Contracts can't be edited directly in the UI, so use the current ones, which might have changed since the UI got them (like payments from games played)
	const prevPlayer =
		p.pid !== undefined ? await idb.merged.players.get(p.pid) : undefined;
	p.contracts = prevPlayer ? helpers.deepCopy(prevPlayer.contracts) : [];
	applyCustomizedContract(p, originalTid, contractInput, contractSeasons);
	updateOwedByTids(p);

	// Handle making player a FA
	if (p.tid === PLAYER.FREE_AGENT && originalTid !== PLAYER.FREE_AGENT) {
		// applyCustomizedContract already ended his contract
		addToFreeAgents(
			p,
			await getNumPlayersTradedAwayNormalizedAll(),
			"noContractToEnd",
		);
	}

	p.imgURL = helpers.stripBbcode(p.imgURL);

	// Fix draft and ratings season
	if (p.tid === PLAYER.UNDRAFTED) {
		if (p.draft.year < season) {
			p.draft.year = season;
		}

		// Once a new draft class is generated, if the next season hasn't started, need to bump up year numbers
		if (p.draft.year === season && actualPhase() >= PHASE.RESIGN_PLAYERS) {
			p.draft.year += 1;
		}

		last(p.ratings).season = p.draft.year;
	} else if (p.tid !== PLAYER.RETIRED) {
		p.retiredYear = Infinity;

		// If a player was a draft prospect (or some other weird shit happened), ratings season might be wrong
		last(p.ratings).season = g.get("season");
	}

	// If player was retired, add ratings (but don't develop, because that would change ratings)
	if (originalTid === PLAYER.RETIRED && p.tid !== PLAYER.RETIRED) {
		if (g.get("season") - last(p.ratings).season > 0) {
			addRatingsRow(p);
		}
	}

	// If player is now retired, check HoF eligibility
	if (
		typeof p.pid === "number" &&
		p.tid === PLAYER.RETIRED &&
		originalTid !== PLAYER.RETIRED
	) {
		await retire(p as Player, conditions, {
			forceHofNotification: true,
		});
	}

	// Recalculate player pos, ovr, pot, and values if necessary
	const originalPot = last(p.ratings).pot;
	develop(p, 0);
	if (!recomputePosOvrPot) {
		// Make sure not to randomly change pot if it was not necessary (no ratings/age change, and in non-basketball sports no pos change).
		// Why do this here, rather than just calling develop only if this stuff changed? Because develop handles PlayerRatings.pos being set to the right value too, and that can change in BBGM even if no ratings change.
		last(p.ratings).pot = originalPot;
	}
	await updateValues(p);

	if (p.tid >= 0 && p.tid !== originalTid) {
		if (!p.transactions) {
			p.transactions = [];
		}
		p.transactions.push({
			season: g.get("season"),
			phase: g.get("phase"),
			tid: p.tid,
			type: "godMode",
		});
	}

	// Fill in player names for relatives
	const relatives: Relative[] = [];

	const getInverseType = (type: Player["relatives"][number]["type"]) => {
		let type2: typeof type;
		if (type === "father") {
			type2 = "son";
		} else if (type === "son") {
			type2 = "father";
		} else {
			type2 = "brother";
		}

		return type2;
	};

	const ensureRelationExists = async (
		p: Player,
		p2: Player,
		type: Player["relatives"][number]["type"],
	) => {
		const type2 = getInverseType(type);

		let name = p.firstName;
		if (p.lastName) {
			name += ` ${p.lastName}`;
		}

		const existingRelation = p2.relatives.find(
			(rel) => rel.type === type2 && rel.pid === p.pid,
		);
		if (existingRelation) {
			// We found relation! Make sure name is correct
			if (name !== existingRelation.name) {
				existingRelation.name = name;
				await idb.cache.players.put(p2);
			}
		} else {
			// Need to add this relation
			p2.relatives.push({
				type: type2,
				pid: p.pid,
				name,
			});
			await idb.cache.players.put(p2);
		}
	};

	for (const rel of p.relatives) {
		const p2 = await idb.merged.players.get(rel.pid);

		if (p2) {
			rel.name = p2.firstName;
			if (p2.lastName) {
				rel.name += ` ${p2.lastName}`;
			}
		}

		if (rel.name !== "") {
			// This will keep names of deleted players too, just not blank entries
			relatives.push(rel);
		}
	}

	p.relatives = relatives;

	if (prevPlayer) {
		// Any relation in here that is no longer in p should be deleted in the corresponding player too
		for (const prevRel of prevPlayer.relatives) {
			const currentRel = p.relatives.find(
				(rel) => rel.type === prevRel.type && rel.pid === prevRel.pid,
			);
			if (!currentRel) {
				// prevRel has been deleted!
				const p2 = await idb.merged.players.get(prevRel.pid);
				if (p2) {
					p2.relatives = p2.relatives.filter(
						(rel) =>
							!(
								rel.type === getInverseType(prevRel.type) &&
								rel.pid === prevPlayer.pid
							),
					);
					await idb.cache.players.put(p2);
				}
			}
		}

		// If the injury was added in this edit, do some stuff depending on what the previous injury was
		const editedInjuryType = p.injury.type !== prevPlayer.injury.type;
		const editedInjuryGames =
			p.injury.gamesRemaining !== prevPlayer.injury.gamesRemaining;
		if (editedInjuryType || editedInjuryGames) {
			let lastInjuriesEntry = p.injuries.at(-1);
			if (lastInjuriesEntry?.type !== prevPlayer.injury.type) {
				// If somehow injuries does not contain the previous injury, ignore it
				lastInjuriesEntry = undefined;
			}

			// Was the injury type changed, or just the duration of injury?
			if (editedInjuryType) {
				// Adjust prevInjuriesEntry, since that old injury no longer applies and it healed prematurely
				if (lastInjuriesEntry) {
					lastInjuriesEntry.games -= prevPlayer.injury.gamesRemaining;
					if (lastInjuriesEntry.games <= 0) {
						// Injury was edited before any days were simmed
						p.injuries.pop();
					}
				}

				if (p.injury.type !== "Healthy") {
					p.injuries.push({
						season: g.get("season"),
						games: p.injury.gamesRemaining,
						type: p.injury.type,
					});
				}
			} else {
				// Only the duration of injury was changed, so adjust lastInjuriesEntry to reflect that
				if (lastInjuriesEntry) {
					const extraGames =
						p.injury.gamesRemaining - prevPlayer.injury.gamesRemaining;
					lastInjuriesEntry.games += extraGames;
					if (lastInjuriesEntry.games <= 0) {
						// Injury was edited before any days were simmed
						p.injuries.pop();
					}
				}
			}
		}
	}

	if (p.tid >= 0) {
		let jerseyNumber = p.jerseyNumber;
		if (jerseyNumber === undefined && actualPhase() <= PHASE.PLAYOFFS) {
			// If no specified jersey number and it's during the season
			jerseyNumber = await genJerseyNumber(p);
		}
		if (jerseyNumber !== undefined) {
			// Update stats row if necessary
			setJerseyNumber(p, jerseyNumber);

			// Extra write so genJerseyNumber sees it
			await idb.cache.players.put(p);

			// If jersey number is the same as a teammate, edit the teammate's
			const conflicts = (
				await idb.cache.players.indexGetAll("playersByTid", p.tid)
			).filter((p2) => p2.pid !== p.pid && p2.jerseyNumber === jerseyNumber);
			for (const conflict of conflicts) {
				const newJerseyNumber = await genJerseyNumber(conflict);
				setJerseyNumber(conflict, newJerseyNumber);
				await idb.cache.players.put(conflict);
			}
		}
	}

	// Save to database, adding pid if it doesn't already exist
	await idb.cache.players.put(p);

	// Only after pid is known - update current relatives
	for (const rel of p.relatives) {
		const p2 = await idb.merged.players.get(rel.pid);

		if (p2) {
			await ensureRelationExists(p as Player, p2, rel.type);
		}
	}

	// In case a player was injured or moved to another team
	await recomputeLocalUITeamOvrs();

	// @ts-expect-error
	return p.pid;
};

export const customizePlayerApi = {
	upsertCustomizedPlayer,
};

type CustomizePlayerApi = typeof customizePlayerApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends CustomizePlayerApi {}
}
