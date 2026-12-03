import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { getTeamInfoBySeason } from "../util/getTeamInfoBySeason.ts";

export type Franchise = {
	abbrev: string;
	imgURL: string | undefined;
	imgURLSmall: string | undefined;
	division: string | undefined;
};

const divisionName = (did: number) => {
	const div = g.get("divs").find((row) => row.did === did);
	const conf = div && g.get("confs").find((row) => row.cid === div.cid);
	return div && conf ? `${conf.name} ${div.name}` : undefined;
};

// The team a player's header is drawn in: his team now, the team of the season being viewed, or the team a retired player is remembered with. Division only describes the present
export const getFranchise = async ({
	tid,
	season,
	current,
}: {
	tid: number | undefined;
	season: number | undefined;
	current: boolean;
}): Promise<Franchise | undefined> => {
	const info = tid === undefined ? undefined : g.get("teamInfoCache")[tid];
	if (tid === undefined || !info) {
		return undefined;
	}
	const abbrev =
		season === undefined
			? info.abbrev
			: ((await getTeamInfoBySeason(tid, season))?.abbrev ?? info.abbrev);
	const t = current ? await idb.cache.teams.get(tid) : undefined;
	return {
		abbrev,
		imgURL: info.imgURL,
		imgURLSmall: info.imgURLSmall,
		division: t ? divisionName(t.did) : undefined,
	};
};
