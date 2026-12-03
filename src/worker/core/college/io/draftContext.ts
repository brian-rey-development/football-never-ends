import {
	COLLEGE_PID_BASE,
	PHASE,
	PLAYER,
} from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { basePoolSize } from "../draft/poolSize.ts";
import { getConsensusEstimate } from "../../player/teamPerception.ts";
import updateOvrMeanStd from "../../player/updateOvrMeanStd.ts";
import { valueFromOvrPot } from "../../player/value.ts";
import { type DraftContext, SMALL_SCHOOL_SHARE } from "@fne/college";

// Starts low because the game carries 55 players where a real team carries 90 in the offseason, and is raised only as far as the free agent market absorbs
export const UNDRAFTED_PER_TEAM = 3;

// The part of a pool that comes from the simulated programs
export const collegeShare = (size: number) =>
	Math.round(size * (1 - SMALL_SCHOOL_SHARE));

export const prospectsOf = async (season: number) => {
	const rows = await idb.cache.players.indexGetAll(
		"playersByDraftYearRetiredYear",
		[[season], [season, Infinity]],
	);
	return rows.filter((p) => p.tid === PLAYER.UNDRAFTED);
};

// A class can still be joined until its draft starts
const beforeDraftOf = (season: number) =>
	season === g.get("season") && actualPhase() <= PHASE.DRAFT_LOTTERY;

const isGenerated = (p: Player) => p.pid < COLLEGE_PID_BASE;

// A league that turned the setting on with a generated class in place already has that class's undrafted players in it
const undraftedSize = (generated: number, size: number) =>
	Math.round(
		UNDRAFTED_PER_TEAM *
			g.get("numActiveTeams") *
			Math.max(0, 1 - generated / size),
	);

// A college row carries no stored value, which is what the market reads when fuzz is off, as in God Mode. The estimate is the exact rating there, so the value is always computed from it. He is valued as a prospect of this draft, at the age the pro league will count once he is one, whatever draft year his row was created with.
const marketValue = (season: number) => (p: Player) =>
	valueFromOvrPot(
		{ ...p, draft: { ...p.draft, year: season } },
		getConsensusEstimate(p),
		{ ovrMean: local.playerOvrMean, ovrStd: local.playerOvrStd },
	);

// What the pro league tells the college world when the season `season` ends. Prospects already in that class count against its room, which is what keeps a replayed season end from promoting a second class.
export const draftContextFor = async (
	season: number,
): Promise<DraftContext<Player>> => {
	await updateOvrMeanStd();
	const base = {
		value: marketValue(season),
		teams: g.get("numActiveTeams"),
	};
	if (!beforeDraftOf(season)) {
		return { ...base, room: 0, undrafted: 0 };
	}
	const existing = await prospectsOf(season);
	const size = basePoolSize();
	return {
		...base,
		room: Math.max(0, collegeShare(size) - existing.length),
		undrafted: undraftedSize(existing.filter(isGenerated).length, size),
	};
};
