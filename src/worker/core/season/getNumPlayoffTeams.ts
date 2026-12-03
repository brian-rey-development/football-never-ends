import type { ByConf } from "../../../common/types/playoffs.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getNumPlayoffByes } from "./getNumPlayoffByes.ts";
import { getPlayoffsByConf } from "./getPlayoffsByConf.ts";

type PlayoffTeamInputs = {
	numRounds: number;
	numPlayoffByes: number;
	playIn: boolean;
	byConf: ByConf;
};

const getNumPlayInTeams = (playIn: boolean, byConf: ByConf) => {
	if (!playIn) {
		return 0;
	}
	return byConf ? 2 * byConf : 2;
};

export const getNumPlayoffTeamsRaw = ({
	numRounds,
	numPlayoffByes,
	playIn,
	byConf,
}: PlayoffTeamInputs) => ({
	numPlayoffTeams: 2 ** numRounds - numPlayoffByes,
	numPlayInTeams: getNumPlayInTeams(playIn, byConf),
});

// A future season has no playoff series yet
const hasPlayIn = async (season: number) => {
	const playoffSeries =
		season > g.get("season")
			? undefined
			: await idb.merged.playoffSeries.get(season);
	return playoffSeries ? !!playoffSeries.playIns : g.get("playIn");
};

const getNumPlayoffTeams = async (season: number) => {
	const numRounds = g.get("numGamesPlayoffSeries", season).length;
	const byConf = await getPlayoffsByConf(season);
	const numPlayoffByes = getNumPlayoffByes({
		numPlayoffByes: g.get("numPlayoffByes", season),
		byConf,
	});
	const playIn = await hasPlayIn(season);

	return getNumPlayoffTeamsRaw({ numRounds, numPlayoffByes, playIn, byConf });
};

export default getNumPlayoffTeams;
