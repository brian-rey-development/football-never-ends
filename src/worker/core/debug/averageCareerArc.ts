import g from "../../util/g.ts";
import { ratingNumber } from "./nextProspect.ts";
import develop from "../player/develop.ts";
import generate from "../player/generate.ts";

const NUM_PLAYERS = 1000; // Number of players per profile
const NUM_SEASONS = 20;

const zeros = () => Array.from({ length: NUM_SEASONS }, () => 0);

const accumulateCareers = (ratingToSave: string) => {
	const averageOvr = zeros();
	const averagePot = zeros();
	const averageRat = zeros();
	for (let i = 0; i < NUM_PLAYERS; i++) {
		const p = generate(0, 19, g.get("season"), true);
		for (let k = 0; k < NUM_SEASONS; k++) {
			averageOvr[k]! += p.ratings[0].ovr;
			averagePot[k]! += p.ratings[0].pot;

			if (ratingToSave) {
				averageRat[k]! += ratingNumber(p.ratings[0], ratingToSave);
			}

			develop(p, 1, true);
		}
	}

	return { averageOvr, averagePot, averageRat };
};

const averageCareerArc = (ratingToSave: string) => {
	console.log(
		'Warning: This does not include "special" draft prospects created in draft.genPlayers',
	);

	const { averageOvr, averagePot, averageRat } =
		accumulateCareers(ratingToSave);

	for (let i = 0; i < NUM_SEASONS; i++) {
		averageOvr[i]! /= NUM_PLAYERS;
		averagePot[i]! /= NUM_PLAYERS;

		if (ratingToSave) {
			averageRat[i]! /= NUM_PLAYERS;
		}
	}

	console.log("ovr:");
	console.log(averageOvr);
	console.log("pot:");
	console.log(averagePot);

	if (ratingToSave) {
		console.log(`${ratingToSave}:`);
		console.log(averageRat);
	}
};

export default averageCareerArc;
