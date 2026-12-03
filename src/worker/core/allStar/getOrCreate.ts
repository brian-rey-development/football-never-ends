import { wait } from "../../../common/wait.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import create from "./create.ts";
import nextGameIsAllStar from "./nextGameIsAllStar.ts";

const MAX_LOCK_WAITS = 10;
const LOCK_WAIT_MS = 100;

let creatingAllStars = false;

// Race condition if this function is called twice at the same time, resulting in two All-Star awards being given per player, except for this lock check which will wait for the 1st one to finish
const waitForOtherCreation = async (season: number) => {
	let allStars = await idb.cache.allStars.get(season);
	let numTimesWaited = 0;
	while (!allStars && creatingAllStars && numTimesWaited < MAX_LOCK_WAITS) {
		await wait(LOCK_WAIT_MS);
		allStars = await idb.cache.allStars.get(season);
		numTimesWaited += 1;
	}
	return allStars;
};

const createAndStore = async () => {
	creatingAllStars = true;
	try {
		const allStars = await create({});
		await idb.cache.allStars.put(allStars);
		creatingAllStars = false;
		return allStars;
	} catch (error) {
		creatingAllStars = false;
		throw error;
	}
};

const getOrCreate = async (season: number) => {
	if (season === g.get("season") && (await nextGameIsAllStar())) {
		return (await waitForOtherCreation(season)) ?? (await createAndStore());
	}

	const allStars = await idb.merged.allStars.get(season);
	return allStars;
};

export default getOrCreate;
