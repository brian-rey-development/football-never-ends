import { PHASE } from "../../../common/constants.ts";
import type { Conf, Div } from "../../../common/types/gameAttributes.ts";
import { last, type NonEmptyArray } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import g from "../../util/g.ts";

type DivConfChange = { newDid: number | undefined; newCid: number | undefined };

const pickNewDivConf = (
	div: Div | undefined,
	conf: Conf | undefined,
	divs: NonEmptyArray<Div>,
): DivConfChange => {
	// Move to correct conference based on did
	if (div) {
		return { newDid: undefined, newCid: div.cid };
	}

	// Put in last division of conference, if possible
	const potentialDiv = conf && divs.filter((d) => d.cid === conf.cid).at(-1);
	if (potentialDiv) {
		return { newDid: potentialDiv.did, newCid: undefined };
	}

	// If this hasn't resulted in a newCid or newDid, we need to pick a new one
	const newDiv = last(divs);
	return { newDid: newDiv.did, newCid: newDiv.cid };
};

const applyDivConf = (
	row: { did: number; cid: number },
	{ newDid, newCid }: DivConfChange,
) => {
	if (newDid !== undefined) {
		row.did = newDid;
	}
	if (newCid !== undefined) {
		row.cid = newCid;
	}
};

const applyToTeamSeason = async (tid: number, change: DivConfChange) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[tid, g.get("season")],
	);

	if (teamSeason) {
		// Also apply team info changes to this season
		applyDivConf(teamSeason, change);
		await idb.cache.teamSeasons.put(teamSeason);
	}
};

// Teams that are already in a division of their conference need no update
const ensureValidDivsConfs = async () => {
	const divs = g.get("divs");
	const confs = g.get("confs");
	for (const t of await idb.cache.teams.getAll()) {
		const div = divs.find((d) => d.did === t.did);
		const conf = confs.find((c) => c.cid === t.cid);
		if (div && conf && conf.cid === div.cid) {
			continue;
		}
		const change = pickNewDivConf(div, conf, divs);
		applyDivConf(t, change);
		await idb.cache.teams.put(t);

		if (actualPhase() < PHASE.PLAYOFFS) {
			await applyToTeamSeason(t.tid, change);
		}
	}
};

export default ensureValidDivsConfs;
