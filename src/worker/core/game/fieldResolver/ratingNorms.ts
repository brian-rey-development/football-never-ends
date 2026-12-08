import type { CompositeRating } from "@fne/football/sim";

// Mean and deviation of each composite among the starters at a position, measured on a generated league of 32 teams
export type NormPosition =
	| "QB"
	| "RB"
	| "WR"
	| "TE"
	| "OL"
	| "DL"
	| "LB"
	| "CB"
	| "S";

type Norm = readonly [mean: number, deviation: number];

export type RatedComposite = Extract<
	CompositeRating,
	| "passingAccuracy"
	| "catching"
	| "rushing"
	| "passBlocking"
	| "runBlocking"
	| "passRushing"
	| "runStopping"
	| "tackling"
	| "passCoverage"
	| "kickingAccuracy"
	| "speed"
>;

export const RATING_NORMS: Record<
	NormPosition,
	Record<RatedComposite, Norm>
> = {
	QB: {
		passingAccuracy: [0.696, 0.108],
		catching: [0.292, 0.097],
		rushing: [0.37, 0.102],
		passBlocking: [0.259, 0.061],
		runBlocking: [0.298, 0.062],
		passRushing: [0.273, 0.045],
		runStopping: [0.218, 0.043],
		tackling: [0.167, 0.055],
		passCoverage: [0.351, 0.083],
		kickingAccuracy: [0.093, 0.084],
		speed: [0.495, 0.151],
	},
	RB: {
		passingAccuracy: [0.231, 0.107],
		catching: [0.405, 0.164],
		rushing: [0.675, 0.057],
		passBlocking: [0.292, 0.07],
		runBlocking: [0.319, 0.052],
		passRushing: [0.29, 0.049],
		runStopping: [0.263, 0.049],
		tackling: [0.255, 0.064],
		passCoverage: [0.479, 0.097],
		kickingAccuracy: [0.099, 0.093],
		speed: [0.754, 0.113],
	},
	WR: {
		passingAccuracy: [0.217, 0.106],
		catching: [0.752, 0.052],
		rushing: [0.375, 0.086],
		passBlocking: [0.223, 0.058],
		runBlocking: [0.247, 0.063],
		passRushing: [0.271, 0.052],
		runStopping: [0.217, 0.048],
		tackling: [0.177, 0.061],
		passCoverage: [0.361, 0.098],
		kickingAccuracy: [0.081, 0.084],
		speed: [0.53, 0.16],
	},
	TE: {
		passingAccuracy: [0.221, 0.081],
		catching: [0.532, 0.125],
		rushing: [0.328, 0.074],
		passBlocking: [0.504, 0.078],
		runBlocking: [0.524, 0.073],
		passRushing: [0.383, 0.04],
		runStopping: [0.335, 0.037],
		tackling: [0.252, 0.068],
		passCoverage: [0.312, 0.067],
		kickingAccuracy: [0.095, 0.102],
		speed: [0.465, 0.145],
	},
	OL: {
		passingAccuracy: [0.21, 0.104],
		catching: [0.119, 0.056],
		rushing: [0.264, 0.057],
		passBlocking: [0.667, 0.042],
		runBlocking: [0.636, 0.04],
		passRushing: [0.396, 0.039],
		runStopping: [0.359, 0.035],
		tackling: [0.246, 0.046],
		passCoverage: [0.229, 0.095],
		kickingAccuracy: [0.087, 0.097],
		speed: [0.232, 0.128],
	},
	DL: {
		passingAccuracy: [0.231, 0.088],
		catching: [0.143, 0.058],
		rushing: [0.286, 0.064],
		passBlocking: [0.442, 0.039],
		runBlocking: [0.437, 0.043],
		passRushing: [0.62, 0.037],
		runStopping: [0.605, 0.037],
		tackling: [0.394, 0.072],
		passCoverage: [0.262, 0.074],
		kickingAccuracy: [0.072, 0.074],
		speed: [0.287, 0.129],
	},
	LB: {
		passingAccuracy: [0.199, 0.105],
		catching: [0.102, 0.053],
		rushing: [0.293, 0.07],
		passBlocking: [0.28, 0.065],
		runBlocking: [0.299, 0.062],
		passRushing: [0.448, 0.074],
		runStopping: [0.468, 0.071],
		tackling: [0.627, 0.053],
		passCoverage: [0.385, 0.096],
		kickingAccuracy: [0.079, 0.077],
		speed: [0.49, 0.152],
	},
	CB: {
		passingAccuracy: [0.171, 0.093],
		catching: [0.108, 0.085],
		rushing: [0.379, 0.053],
		passBlocking: [0.163, 0.052],
		runBlocking: [0.215, 0.049],
		passRushing: [0.224, 0.047],
		runStopping: [0.213, 0.043],
		tackling: [0.251, 0.07],
		passCoverage: [0.706, 0.054],
		kickingAccuracy: [0.077, 0.074],
		speed: [0.84, 0.1],
	},
	S: {
		passingAccuracy: [0.186, 0.097],
		catching: [0.079, 0.056],
		rushing: [0.397, 0.049],
		passBlocking: [0.226, 0.065],
		runBlocking: [0.271, 0.062],
		passRushing: [0.309, 0.06],
		runStopping: [0.331, 0.066],
		tackling: [0.482, 0.098],
		passCoverage: [0.661, 0.068],
		kickingAccuracy: [0.086, 0.086],
		speed: [0.815, 0.088],
	},
};
