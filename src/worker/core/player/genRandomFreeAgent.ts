import type { Player } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import name from "./name.ts";
import { randInt } from "../../../common/random.ts";

const DEFAULT_MIN_AGE = 25;
const DEFAULT_MAX_AGE = 31;

const hasAgeLimits = (forceRetireAge: number, draftMax: number) =>
	forceRetireAge > DEFAULT_MIN_AGE ||
	(forceRetireAge < DEFAULT_MAX_AGE && forceRetireAge >= draftMax);

// Adjust for age limits
const getFreeAgentAgeRange = (): [number, number] => {
	const forceRetireAge = g.get("forceRetireAge");
	const [draftMin, draftMax] = g.get("draftAges");
	const offset = g.get("phase") > PHASE.REGULAR_SEASON ? 0 : 1;

	if (hasAgeLimits(forceRetireAge, draftMax)) {
		return [draftMax + offset, forceRetireAge - 1 + offset];
	}
	if (draftMin <= DEFAULT_MIN_AGE) {
		return [DEFAULT_MIN_AGE, DEFAULT_MAX_AGE];
	}

	const minAge = draftMin + offset;
	const maxAge =
		DEFAULT_MAX_AGE > forceRetireAge
			? forceRetireAge - 1 + offset
			: DEFAULT_MAX_AGE;
	return [minAge, minAge > maxAge ? draftMax + offset : maxAge];
};

const genCandidate = async (age: number) => {
	const draftYear = g.get("season") - (age - 22);
	const p = generate(PLAYER.FREE_AGENT, age, draftYear, false, await name());
	p.ratings[0].season = g.get("season"); // HACK!!!
	develop(p, 0);
	return p;
};

const genRandomFreeAgent = async (): Promise<Player> => {
	const [minAge, maxAge] = getFreeAgentAgeRange();

	for (let i = 0; i < 1000; i++) {
		const p = await genCandidate(randInt(minAge, maxAge));
		if (p.ratings[0].ovr <= 40) {
			await idb.cache.players.add(p); // Create pid
			return p as Player;
		}
	}

	throw new Error("genRandomFreeAgent failed");
};

export default genRandomFreeAgent;
