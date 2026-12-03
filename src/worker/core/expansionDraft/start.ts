import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import autoProtect from "./autoProtect.ts";
import { PHASE } from "../../../common/constants.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";
import genOrderFantasy from "../draft/genOrderFantasy.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const collectProtectedPids = async (
	protectedPidsByTid: Record<number, number[]>,
) => {
	const protectedPids: number[] = [];
	for (const [tidString, pids] of Object.entries(protectedPidsByTid)) {
		const tid = Number.parseInt(tidString);
		if (userControlsTeam(tid)) {
			protectedPids.push(...pids);
		} else {
			const autoPids = await autoProtect(tid);
			protectedPids.push(...autoPids);
		}
	}
	return protectedPids;
};

const getAvailablePids = async (protectedPids: number[]) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	return players
		.filter((p) => !protectedPids.includes(p.pid))
		.map((p) => p.pid);
};

const getProtectionState = () => {
	const expansionDraft = helpers.deepCopy(g.get("expansionDraft"));

	if (
		g.get("phase") !== PHASE.EXPANSION_DRAFT ||
		expansionDraft.phase !== "protection"
	) {
		throw new Error("Invalid expansion draft phase");
	}

	return expansionDraft;
};

const start = async () => {
	const expansionDraft = getProtectionState();

	local.fantasyDraftResults = [];

	const protectedPids = await collectProtectedPids(
		expansionDraft.protectedPids,
	);
	const availablePids = await getAvailablePids(protectedPids);

	// Move draft picks around, like fantasy draft
	await genOrderFantasy(expansionDraft.expansionTids, "expansion");

	await setGameAttributes({
		expansionDraft: {
			phase: "draft",
			numPerTeam: expansionDraft.numPerTeam,
			numPerTeamDrafted: {},
			expansionTids: expansionDraft.expansionTids,
			availablePids,
		},
	});

	await updatePlayMenu();
};

export default start;
