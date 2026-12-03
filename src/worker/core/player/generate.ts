import genRatings from "./genRatings.ts";
import g from "../../util/g.ts";
import type { PlayerRatings } from "@fne/football";
import type { PlayerWithoutKey, Race } from "../../../common/types/player.ts";
import type { NonEmptyArray, Rng } from "@fne/kernel";
import genWeight from "./genWeight.ts";
import genMoodTraits from "./genMoodTraits.ts";
import { generateFace } from "../../util/face.ts";

type GenerateInfo = {
	college: string;
	country: string;
	firstName: string;
	lastName: string;
	race: Race;
};

const genActualHeightInInches = (heightInInches: number) => {
	let actualHeightInInches = g.get("heightFactor") * heightInInches;
	if (g.get("gender") === "female") {
		// Ratio comes from average USA stats
		actualHeightInInches *= 0.92;
	}
	return Math.round(actualHeightInInches);
};

const healthyInjury = () => ({
	type: "Healthy",
	gamesRemaining: 0,
});

const minimumContractDemand = () => ({
	amount: g.get("minContract"),
	exp: g.get("season") + 1,
});

const blankDraft = (draftYear: number) => ({
	round: 0,
	pick: 0,
	tid: -1,
	originalTid: -1,
	year: draftYear,
	pot: 0,
	ovr: 0,
	skills: [],
});

type BuildInputs = {
	tid: number;
	age: number;
	draftYear: number;
	info: GenerateInfo;
	ratings: PlayerRatings;
	actualHeightInInches: number;
	weight: number;
	rng: Rng;
};

// Value fields should be set by updateValues after player is completely done (automatic in develop)
const emptyPlayerFields = () => ({
	awards: [],
	contractDemand: minimumContractDemand(),
	contracts: [],
	gamesUntilTradable: 0,
	imgURL: "",
	injury: healthyInjury(),
	injuries: [],
	numDaysFreeAgent: 0,
	ptModifier: 1,
	relatives: [],
	retiredYear: Infinity,
	rosterOrder: 666, // Will be set later
	stats: [],
	statsTids: [],
	transactions: [],
	yearsFreeAgent: 0,
	value: 0,
	valueNoPot: 0,
});

const buildPlayer = (inputs: BuildInputs): PlayerWithoutKey => {
	const { tid, age, info, ratings, rng } = inputs;
	const ratingsArray: NonEmptyArray<PlayerRatings> = [ratings];

	return {
		...emptyPlayerFields(),
		born: { year: g.get("season") - age, loc: info.country },
		college: info.college,
		draft: blankDraft(inputs.draftYear),
		face: generateFace({ race: info.race }, rng),
		firstName: info.firstName,
		hgt: inputs.actualHeightInInches,
		lastName: info.lastName,
		moodTraits: genMoodTraits(rng),
		ratings: ratingsArray,
		tid,
		weight: inputs.weight,
	};
};

const DEFAULT_INFO: GenerateInfo = {
	college: "College",
	country: "Country",
	firstName: "FirstName",
	lastName: "LastName",
	race: "asian",
};

const drawBodyAndRatings = (
	draftYear: number,
	newLeague: boolean,
	rng: Rng,
) => {
	const { heightInInches, ratings } = genRatings(
		newLeague ? g.get("startingSeason") : draftYear,
		rng,
	);
	const weight = genWeight(ratings.hgt, ratings.stre, undefined, rng);
	const actualHeightInInches = genActualHeightInInches(heightInInches);
	return { ratings, weight, actualHeightInInches };
};

const generate = (
	tid: number,
	age: number,
	draftYear: number,
	newLeague: boolean,
	info: GenerateInfo = DEFAULT_INFO,
	rng: Rng = Math.random,
): PlayerWithoutKey => {
	const body = drawBodyAndRatings(draftYear, newLeague, rng);
	return buildPlayer({ tid, age, draftYear, info, rng, ...body });
};

export default generate;
