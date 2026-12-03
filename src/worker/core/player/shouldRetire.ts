import { PLAYER } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import type { Player } from "../../../common/types/player.ts"; // Players meeting one of these cutoffs might retire
import { range } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import { gauss } from "../../../common/random.ts";

const NUM_REDSHIRT_YEARS_ALLOWED = 1;

// Initialize with all possible seasons played, in case a player was unsigned an entire year so there is no entry in p.stats. No redshirt seasons before league was created, since we have no stats then. If a season has games played, it can't be a redshirt season
const getRedshirtSeasons = (p: Player) => {
	const firstPossibleRedshirtSeason = Math.max(
		g.get("startingSeason"),
		p.draft.year + 1,
	);
	const redshirtSeasons = new Set(
		range(firstPossibleRedshirtSeason, g.get("season") + 1),
	);
	for (const row of p.stats) {
		if ((row.gp ?? 0) > 0) {
			redshirtSeasons.delete(row.season);
		}
	}
	return redshirtSeasons;
};

const checkForceRetireSeasons = (p: Player) => {
	const numRedshirtSeasons = Math.min(
		NUM_REDSHIRT_YEARS_ALLOWED,
		getRedshirtSeasons(p).size,
	);
	const numSeasonsInLeague = g.get("season") - p.draft.year;

	return numSeasonsInLeague - numRedshirtSeasons >= g.get("forceRetireSeasons");
};

// A draft passes over about a hundred college players a year. One who never had a team and went a whole season without one leaves football, since the rules below would keep him among the free agents until the minimum retirement age.
const wentUnsignedOutOfCollege = (p: Player) =>
	p.collegeCareer !== undefined &&
	p.tid === PLAYER.FREE_AGENT &&
	p.stats.length === 0 &&
	p.draft.year < g.get("season");

const MIN_POT = 50;

const getMaxAge = (pos: string) =>
	pos === "QB" || pos === "P" || pos === "K" ? 35 : 32;

// Players older than maxAge or without a contract might retire. Originally this used pot, but pot is about 1.1*value, and value is consistent in leagues with different ratings distributions
const retiresFromAgeOrPotential = (p: Player, age: number) => {
	const maxAge = getMaxAge(last(p.ratings).pos);
	const pot = 1.1 * p.value;
	if (age <= maxAge && !(pot < MIN_POT && p.tid === PLAYER.FREE_AGENT)) {
		return false;
	}

	// 0.025 for each year beyond maxAge
	const excessAge = age > maxAge ? (age - maxAge) / 40 : 0;
	// 0.02 for each potential rating below MIN_POT (this can be negative)
	const excessPot = (MIN_POT - pot) / 50;
	return excessAge + excessPot + gauss(0, 1) > 0;
};

const isForcedToRetire = (p: Player, age: number) => {
	const forceRetireAge = g.get("forceRetireAge");
	return (
		(forceRetireAge >= g.get("draftAges")[1] && age >= forceRetireAge) ||
		(g.get("forceRetireSeasons") > 0 && checkForceRetireSeasons(p)) ||
		wentUnsignedOutOfCollege(p)
	);
};

const shouldRetire = (p: Player): boolean => {
	const age = g.get("season") - p.born.year;
	if (isForcedToRetire(p, age)) {
		return true;
	}
	if (age < g.get("minRetireAge")) {
		return false;
	}

	// Retire players who have been free agents for more than one years
	return (
		retiresFromAgeOrPotential(p, age) ||
		(p.tid === PLAYER.FREE_AGENT && p.yearsFreeAgent >= 1)
	);
};

export default shouldRetire;
