import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import { NotEnoughTeamsError } from "../draft/genOrder.ts";
import { promoteCollegeClass } from "../draft/collegeClasses.ts";
import genOrder from "../draft/genOrder.ts";
import genPlayers from "../draft/genPlayers.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

// Formula badly fit to http://www.ssa.gov/oact/STATS/table4c6.html
const diesThisYear = (p: Player, currentSeason: number) => {
	if (typeof p.diedYear === "number") {
		return false;
	}

	// Skip real players dying young
	if (p.real && currentSeason - p.born.year < 70) {
		return false;
	}

	const probDeath =
		0.0001165111 * Math.exp(0.0761889274 * (currentSeason - p.born.year));
	return Math.random() < probDeath;
};

// Kill off old retired players (done here since not much else happens in this phase change, so making it a little
// slower is fine). For performance reasons, this assumes that any player drafted more than 110 years ago is dead
// already. If that's not true, congrats on immortality!
const killOldRetiredPlayers = async (currentSeason: number) => {
	const playersWhoDied: Player[] = [];
	await idb.merged.players.forEach(
		{ retired: true, minDraftYear: currentSeason - 110 },
		(p) => {
			if (diesThisYear(p, currentSeason)) {
				p.diedYear = currentSeason;
				playersWhoDied.push(p);
			}
		},
	);

	await idb.cache.players.putAll(playersWhoDied);
};

const genOrderOrNoLottery = async (conditions: Conditions) => {
	try {
		await genOrder(false, conditions);
	} catch (error) {
		if (!(error instanceof NotEnoughTeamsError)) {
			throw error;
		}

		// If not enough teams, do no lottery
		await genOrder(false, conditions, "noLottery");
	}
};

// Run lottery only if it hasn't been done yet
const ensureDraftOrder = async (
	currentSeason: number,
	conditions: Conditions,
) => {
	const draftLotteryResult =
		await idb.merged.draftLotteryResults.get(currentSeason);
	if (!draftLotteryResult) {
		await genOrderOrNoLottery(conditions);
	}
};

// This is a hack to handle weird cases where already-drafted players have draft.year set to the current season, which fucks up the draft UI
const fixAlreadyDraftedPlayers = async (currentSeason: number) => {
	const players = (await idb.cache.players.getAll()).filter(
		(p) => p.draft.year === currentSeason && p.tid >= 0,
	);
	if (players.length > 0) {
		for (const p of players) {
			p.draft.year -= 1;
		}
		await idb.cache.players.putAll(players);
	}
};

// A class that was still waiting, as after a league opened in this phase with a season end to catch up, and then the small-school share
const addDraftClass = async (currentSeason: number) => {
	await promoteCollegeClass();
	await genPlayers(currentSeason);
};

const draftRedirect = () => ({
	url: helpers.leagueUrl(["draft"]),
	text: "View the draft",
});

const newPhaseDraft = async (conditions: Conditions): Promise<PhaseReturn> => {
	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();

	const currentSeason = g.get("season");
	await killOldRetiredPlayers(currentSeason);
	await addDraftClass(currentSeason);

	const hasDraft = g.get("draftType") !== "freeAgents";
	if (hasDraft) {
		await ensureDraftOrder(currentSeason, conditions);
		await fixAlreadyDraftedPlayers(currentSeason);
	}

	await setGameAttributes({ otherTeamsWantToHire: false });
	return { redirect: hasDraft ? draftRedirect() : undefined };
};

export default newPhaseDraft;
