import { clamp, type Rng } from "@fne/kernel";
import type { RatingKey } from "@fne/football";
import g from "../../util/g.ts";
import { genBaseRatings } from "./genBaseRatings.ts";
import pos from "./pos.ts";

// Should correspond to defaultGameAttributes.draftAges[0], but maybe they will diverge in the future..
const DEFAULT_AGE = 21;

const RATINGS_AGE_ADJUSTED: RatingKey[] = [
	"stre",
	"endu",
	"thv",
	"thp",
	"tha",
	"bsc",
	"elu",
	"rtr",
	"hnd",
	"rbk",
	"pbk",
	"pcv",
	"tck",
	"prs",
	"rns",
	"kpw",
	"kac",
	"ppw",
	"pac",
];

const RATINGS_DEVELOP_SLOW: RatingKey[] = ["spd"];

const shiftRatings = (
	ratings: Record<RatingKey, number>,
	keys: RatingKey[],
	delta: number,
) => {
	for (const rtg of keys) {
		ratings[rtg] = clamp(ratings[rtg] + delta, 0, 100);
	}
};

// Apply bonus/penalty based on age, to simulate extra/fewer years of development that a player should have gotten. For older players, this is bounded by an upper limit, because players stop developing eventually. You might think player.develop should be used here, at least for old players, but that would result in old players all being horrible, which is no fun.
const applyDraftAgeAdjustment = (ratings: Record<RatingKey, number>) => {
	const age = clamp(g.get("draftAges")[0], -Infinity, 30);
	const ageDiff = age - DEFAULT_AGE;
	if (ageDiff === 0) {
		return;
	}

	const scale = Math.round(3 * Math.sign(ageDiff) * Math.abs(ageDiff));
	shiftRatings(ratings, RATINGS_AGE_ADJUSTED, scale);
	shiftRatings(ratings, RATINGS_DEVELOP_SLOW, Math.round(scale / 2));
};

const genRatings = (season: number, rng: Rng = Math.random) => {
	const { heightInInches, ratings } = genBaseRatings(season, rng);

	applyDraftAgeAdjustment(ratings);

	ratings.pos = pos(ratings);

	return {
		heightInInches,
		ratings,
		// genPos,
	};
};

export default genRatings;
