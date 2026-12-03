import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { RATINGS, DEFAULT_LEVEL } from "@fne/football";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { logProgress, nextProspect, ratingNumber } from "./nextProspect.ts";
import develop from "../player/develop.ts";

const CAREER_SEASONS = 20;

type Dists = Record<string, number[]>;

const developThroughCareer = (
	p: PlayerWithoutKey,
	keys: string[],
	maxRatings: Record<string, number>,
	maxAges: Record<string, number>,
) => {
	for (let j = 0; j < CAREER_SEASONS; j++) {
		develop(p, 1, false, DEFAULT_LEVEL, true);
		p.born.year -= 1; // Aging after develop

		for (const key of keys) {
			const rating = ratingNumber(p.ratings[0], key);
			if (rating > maxRatings[key]!) {
				maxRatings[key] = rating;
				maxAges[key] = g.get("season") - p.born.year;
			}
		}
	}
};

const trackCareerMaxes = (p: PlayerWithoutKey, ratings: Dists, ages: Dists) => {
	const keys = Object.keys(ratings);
	const maxRatings: Record<string, number> = {};
	const maxAges: Record<string, number> = {};
	for (const key of keys) {
		maxRatings[key] = ratingNumber(p.ratings[0], key);
		maxAges[key] = g.get("season") - p.draft.year;
	}

	developThroughCareer(p, keys, maxRatings, maxAges);

	for (const key of keys) {
		ratings[key]!.push(maxRatings[key]!);
		ages[key]!.push(maxAges[key]!);
	}
};

const printDistribution = (
	key: string,
	ratings: number[],
	ages: number[],
	numPlayers: number,
) => {
	const q1 = Math.floor(0.25 * numPlayers);
	const q2 = Math.floor(0.5 * numPlayers);
	const q3 = Math.floor(0.75 * numPlayers);

	ratings.sort((a, b) => a - b);
	ages.sort((a, b) => a - b);
	const ranges = [
		ratings[0],
		ratings[q1],
		ratings[q2],
		ratings[q3],
		ratings.at(-1),
	];
	const ageRanges = [
		ages[0],
		ages[q1],
		ages[q2],
		ages[q3],
		ages[ratings.length - 1],
	];
	const num100s = ratings.filter((x) => x === 100).length;
	console.log(`${key}:`);
	console.log(`Max ratings: ${JSON.stringify(ranges)}`);
	console.log(`Ages of max ratings: ${JSON.stringify(ageRanges)}`);
	console.log(`Number of 100s: ${num100s}`);
	console.log("");
};

const maxRatingDists = async (numPlayers: number = 100) => {
	// Each player gets one entry per array: their career max in a rating
	const ratings: Dists = {};

	for (const rating of ["ovr", ...RATINGS]) {
		ratings[rating] = [];
	}

	const ages = helpers.deepCopy(ratings);
	const playersToProcess: PlayerWithoutKey[] = [];

	for (let i = 0; i < numPlayers; i++) {
		const p = await nextProspect(playersToProcess);
		logProgress(i, numPlayers);
		trackCareerMaxes(p, ratings, ages);
	}

	console.log("Ranges are min/q1/median/q3/max");

	for (const key of Object.keys(ratings)) {
		printDistribution(key, ratings[key]!, ages[key]!, numPlayers);
	}
};

export default maxRatingDists;
