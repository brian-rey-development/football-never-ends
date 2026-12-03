import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";

// Marks the teams as locked in once the game starts. The Math.random call keeps the random stream of seeded leagues as it was when this step still drew a pick.
const finalize = async () => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	if (!allStars) {
		throw new Error("allStars not found");
	}

	Math.random();
	allStars.finalized = true;
	await idb.cache.allStars.put(allStars);
};

export default finalize;
