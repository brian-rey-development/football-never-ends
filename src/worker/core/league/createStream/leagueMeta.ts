import type { League } from "../../../../common/types/league.ts";
import type { Team } from "../../../../common/types/team.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import remove from "../remove.ts";

type NewLeagueInfo = { lid: number; name: string; teams: Team[]; tid: number };

const newLeagueRow = ({ lid, name, teams, tid }: NewLeagueInfo): League => {
	const t = teams[tid]!;
	return {
		lid,
		name,
		tid,
		phaseText: "",
		teamName: t.name,
		teamRegion: t.region,
		heartbeatID: undefined,
		heartbeatTimestamp: undefined,
		difficulty: g.get("difficulty"),
		created: new Date(),
		lastPlayed: new Date(),
		startingSeason: g.get("startingSeason"),
		season: g.get("season"),
		imgURL: t.imgURLSmall ?? t.imgURL,
	};
};

/** Adds the new league to the list of leagues, over the one with the same id when the user is importing over an old league. */
export const addLeagueMeta = async (info: NewLeagueInfo) => {
	const l = newLeagueRow(info);

	const oldLeague = await idb.meta.get("leagues", info.lid);
	await remove(info.lid);
	if (oldLeague) {
		l.created = oldLeague.created;
		l.starred = oldLeague.starred;
	}

	await idb.meta.add("leagues", l);
};
