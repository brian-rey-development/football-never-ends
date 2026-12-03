import { DEFAULT_LEVEL } from "@fne/football";
import { range } from "../../../common/utils.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { logProgress, nextProspect, ratingNumber } from "./nextProspect.ts";
import develop from "../player/develop.ts";

const NUM_SEASONS = 20;
const RATING_KEYS = [
	"ovr",
	"stre",
	"spd",
	"jmp",
	"endu",
	"ins",
	"dnk",
	"ft",
	"fg",
	"tp",
	"oiq",
	"diq",
	"drb",
	"pss",
	"reb",
];

type SeasonRatings = Record<string, number[]>;

const blankSeasonRatings = (): SeasonRatings => {
	const season: SeasonRatings = {};
	for (const key of RATING_KEYS) {
		season[key] = [];
	}
	return season;
};

const recordCareer = (p: PlayerWithoutKey, ratings: SeasonRatings[]) => {
	for (let j = 0; j < NUM_SEASONS; j++) {
		develop(p, 1, false, DEFAULT_LEVEL, true);
		p.born.year -= 1; // Aging after develop

		const season = ratings[j]!;
		for (const key of Object.keys(season)) {
			season[key]!.push(ratingNumber(p.ratings[0], key));
		}
	}
};

const printCareerArcs = (ratings: SeasonRatings[], numPlayers: number) => {
	const q1 = Math.floor(0.25 * numPlayers);
	const q2 = Math.floor(0.5 * numPlayers);
	const q3 = Math.floor(0.75 * numPlayers);
	console.log("Career arc for the q1/median/q3 player");

	for (const key of Object.keys(ratings[0]!)) {
		const ratingsForKey = ratings.map((r) => r[key]!.sort((a, b) => a - b));
		console.log(`${key}:`);
		console.log(`q1: ${JSON.stringify(ratingsForKey.map((row) => row[q1]))}`);
		console.log(`q2: ${JSON.stringify(ratingsForKey.map((row) => row[q2]))}`);
		console.log(`q3: ${JSON.stringify(ratingsForKey.map((row) => row[q3]))}`);
		console.log("");
	}
};

const avgRatingDists = async (numPlayers: number = 100) => {
	const ratings = range(NUM_SEASONS).map(blankSeasonRatings);
	const playersToProcess: PlayerWithoutKey[] = [];

	for (let i = 0; i < numPlayers; i++) {
		const p = await nextProspect(playersToProcess);
		logProgress(i, numPlayers);
		recordCareer(p, ratings);
	}

	printCareerArcs(ratings, numPlayers);
};

export default avgRatingDists;
