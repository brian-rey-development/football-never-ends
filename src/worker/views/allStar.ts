import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import getOrCreate from "../core/allStar/getOrCreate.ts";
import nextGameIsAllStar from "../core/allStar/nextGameIsAllStar.ts";
import type { AllStars } from "../../common/types/allStar.ts";

const yoursOf = (allStars: AllStars) => {
	const userTids = g.get("userTids");
	return [
		...allStars.teams[0],
		...allStars.teams[1],
		...allStars.remaining,
	].filter((p) => userTids.includes(p.tid)).length;
};

const gameOf = (allStars: AllStars) => {
	const sizes: [number, number] = [
		allStars.teams[0].length,
		allStars.teams[1].length,
	];
	return {
		teamNames: allStars.teamNames,
		sizes,
		replacements: allStars.remaining.length,
		yours: yoursOf(allStars),
		finalized: allStars.finalized,
		gid: allStars.gid,
		score: allStars.score,
		sPts: allStars.sPts,
		overtimes: allStars.overtimes,
		mvp: allStars.mvp,
	};
};

export default defineView({
	id: "allStar",
	load: async ({ updateEvents }) => {
		if (updateEvents.has("firstRun") || updateEvents.has("gameSim")) {
			const season = g.get("season");
			const allStars = await getOrCreate(season);

			return {
				allStarType: allStars?.type ?? "top",
				season,
				nextGameIsAllStar: await nextGameIsAllStar(),
				game: allStars ? gameOf(allStars) : undefined,
			};
		}
	},
});
