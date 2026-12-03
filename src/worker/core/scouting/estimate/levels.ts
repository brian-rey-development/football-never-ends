import { DEFAULT_LEVEL } from "@fne/football";
import {
	exactEstimate,
	type DisplayOptions,
	type ScoutingPlayer,
} from "@fne/football/scouting";
import { estimateRatings } from "./liveEstimator.ts";
import type { PlayerRatings } from "@fne/football";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import getLevelLastThree from "../../finances/getLevelLastThree.ts";
import { isFuzzDisabled } from "./fuzz.ts";
// Levels only move a little per game, so one snapshot per league, season, phase and team keeps estimates stable between page loads. Snapshots are never dropped, so a past phase still resolves to what the level was then and nothing can read a level that was loaded for another phase.
export const getScoutingKey = (tid: number) =>
	`${g.get("lid")}:${g.get("season")}:${g.get("phase")}:${tid}`;

const loadLevel = async (tid: number) => {
	if (tid < 0) {
		return DEFAULT_LEVEL;
	}

	// A team that is not in the cache yet, like during league creation, has the default budget
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		return DEFAULT_LEVEL;
	}

	return getLevelLastThree("scouting", { tid, t });
};

export const loadScoutingLevels = async (tids: number[]) => {
	for (const tid of tids) {
		const key = getScoutingKey(tid);
		if (!local.scoutingLevels.has(key)) {
			local.scoutingLevels.set(key, await loadLevel(tid));
		}
	}
};

// Loading is asynchronous and reading is not, so a missing level is a bug in the caller and not something to guess at
export const getScoutingLevel = (tid: number) => {
	const level = local.scoutingLevels.get(getScoutingKey(tid));
	if (level === undefined) {
		throw new Error(`Scouting level of team ${tid} was not loaded`);
	}
	return level;
};

export const loadUserScoutingLevel = () =>
	loadScoutingLevels([g.get("userTid")]);

// The scouting level of tid must already be loaded, unless estimates are exact (god mode, multi team mode and exhibition games, which have no league to read a level from)
export const getTeamEstimate = (
	tid: number,
	p: ScoutingPlayer,
	row: PlayerRatings,
	options?: DisplayOptions,
) => {
	if (!options?.force && isFuzzDisabled()) {
		return exactEstimate(row);
	}
	return estimateRatings(p, row, tid, getScoutingLevel(tid), {
		...options,
		purpose: "display",
	});
};

export const getUserEstimate = (
	p: ScoutingPlayer,
	row: PlayerRatings,
	options?: DisplayOptions,
) => getTeamEstimate(g.get("userTid"), p, row, options);

const OVR_POT_ONLY = { ovrs: false, intervals: false };

// For views that only need the single ovr/pot the user's team believes in. Pot is undefined while the team can't see the player's potential, and views show that as "?".
export const getUserOvrPot = (p: ScoutingPlayer, row: PlayerRatings) => {
	const { ovr, pot, potVisible } = getUserEstimate(p, row, OVR_POT_ONLY);
	return { ovr, pot: potVisible ? pot : undefined };
};
