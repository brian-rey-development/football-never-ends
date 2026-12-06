import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";

// Marks the teams as locked in once the game starts
const finalize = async () => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	if (!allStars) {
		throw new Error("allStars not found");
	}

	allStars.finalized = true;
	await idb.cache.allStars.put(allStars);
};

export default finalize;
